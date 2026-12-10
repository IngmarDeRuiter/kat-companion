# Leest of zet de posities van de bureaubladiconen via Explorer (IFolderView). Raakt nooit bestanden aan.
#   icons.ps1 list  -> JSON { autoArrange, origin: { x, y }, icons: [{ key, x, y }] }
#                      origin = linkerbovenhoek van het bureaublad in (fysieke) schermpixels
#   icons.ps1 set   -> leest van stdin base64(JSON [{ key, x, y }]), geeft JSON { moved }
param([Parameter(Mandatory)][ValidateSet('list', 'set')][string]$Mode)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class DesktopIcons {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int x, y; }

  // Alleen de volgorde van de methodes telt (COM-vtable); de _N-methodes worden niet gebruikt.
  [ComImport, Guid("85CB6900-4D95-11CF-960C-0080C7F4EE85"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
  interface IShellWindows {
    void _1(); void _2(); void _3(); void _4(); void _5(); void _6(); void _7(); void _8();
    [return: MarshalAs(UnmanagedType.IDispatch)]
    object FindWindowSW([In] ref object loc, [In] ref object root, int cls, out int hwnd, int options);
  }
  [ComImport, Guid("6D5140C1-7436-11CE-8034-00AA006009FA"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IServiceProvider {
    [return: MarshalAs(UnmanagedType.IUnknown)] object QueryService([In] ref Guid sid, [In] ref Guid iid);
  }
  [ComImport, Guid("000214E2-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellBrowser {
    void _1(); void _2(); void _3(); void _4(); void _5(); void _6(); void _7(); void _8(); void _9(); void _10(); void _11(); void _12();
    [return: MarshalAs(UnmanagedType.IUnknown)] object QueryActiveShellView();
  }
  [ComImport, Guid("CDE725B0-CCC9-4519-917E-325D72FAB4CE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IFolderView {
    void _1(); void _2();
    [return: MarshalAs(UnmanagedType.IUnknown)] object GetFolder([In] ref Guid iid);
    IntPtr Item(int index);
    int ItemCount(uint flags);
    void _6(); void _7(); void _8();
    POINT GetItemPosition(IntPtr pidl);
    void _10(); void _11();
    [PreserveSig] int GetAutoArrange();
    void _13();
    void SelectAndPositionItems(uint count, [In, MarshalAs(UnmanagedType.LPArray)] IntPtr[] pidls, [In, MarshalAs(UnmanagedType.LPArray)] POINT[] points, uint flags);
  }
  [ComImport, Guid("000214E6-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellFolder {
    void _1(); void _2(); void _3(); void _4(); void _5(); void _6(); void _7(); void _8();
    void GetDisplayNameOf(IntPtr pidl, uint flags, IntPtr strret);
  }
  [ComImport, Guid("000214E3-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellView { IntPtr GetWindow(); }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr hwnd, ref POINT p);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
  [DllImport("shlwapi.dll", PreserveSig = false)]
  static extern void StrRetToBSTR(IntPtr strret, IntPtr pidl, [MarshalAs(UnmanagedType.BStr)] out string s);

  static IFolderView view;
  static IShellFolder folder;

  static void Open() {
    if (view != null) return;
    var wins = (IShellWindows)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("9BA05972-F6A8-11CF-A442-00A0C90A8F39")));
    object loc = 0, root = null; int hwnd;
    var sp = (IServiceProvider)wins.FindWindowSW(ref loc, ref root, 8 /* SWC_DESKTOP */, out hwnd, 1 /* SWFO_NEEDDISPATCH */);
    Guid sid = new Guid("4C96BE40-915C-11CF-99D3-00AA004AE837"), iidBrowser = typeof(IShellBrowser).GUID, iidFolder = typeof(IShellFolder).GUID;
    view = (IFolderView)((IShellBrowser)sp.QueryService(ref sid, ref iidBrowser)).QueryActiveShellView();
    folder = (IShellFolder)view.GetFolder(ref iidFolder);
  }

  public static bool AutoArrange() { Open(); return view.GetAutoArrange() == 0; }

  public static POINT Origin() {
    Open();
    SetThreadDpiAwarenessContext(new IntPtr(-4)); // per monitor: echte pixels, anders rekent Windows ze om
    IntPtr hwnd = FindWindowEx(((IShellView)view).GetWindow(), IntPtr.Zero, "SysListView32", null);
    var p = new POINT();
    if (hwnd == IntPtr.Zero || !ClientToScreen(hwnd, ref p)) throw new Exception("bureaubladvenster niet gevonden");
    return p;
  }

  static string Key(IntPtr pidl) {
    IntPtr buf = Marshal.AllocCoTaskMem(600);
    try {
      folder.GetDisplayNameOf(pidl, 0x8000 /* SHGDN_FORPARSING */, buf);
      string s; StrRetToBSTR(buf, pidl, out s); return s;
    } finally { Marshal.FreeCoTaskMem(buf); }
  }

  public class Icon { public string key; public int x, y; }

  public static List<Icon> List() {
    Open();
    var result = new List<Icon>();
    int n = view.ItemCount(2 /* SVGIO_ALLVIEW */);
    for (int i = 0; i < n; i++) {
      IntPtr pidl = view.Item(i);
      try { POINT p = view.GetItemPosition(pidl); result.Add(new Icon { key = Key(pidl), x = p.x, y = p.y }); }
      finally { Marshal.FreeCoTaskMem(pidl); }
    }
    return result;
  }

  public static int Set(string[] keys, int[] xs, int[] ys) {
    Open();
    var pidls = new List<IntPtr>(); var points = new List<POINT>(); var all = new List<IntPtr>();
    try {
      int n = view.ItemCount(2);
      for (int i = 0; i < n; i++) {
        IntPtr pidl = view.Item(i); all.Add(pidl);
        int k = Array.IndexOf(keys, Key(pidl));
        if (k >= 0) { pidls.Add(pidl); points.Add(new POINT { x = xs[k], y = ys[k] }); }
      }
      if (pidls.Count > 0) view.SelectAndPositionItems((uint)pidls.Count, pidls.ToArray(), points.ToArray(), 0x80 /* SVSI_POSITIONITEM */);
    } finally { foreach (var p in all) Marshal.FreeCoTaskMem(p); }
    return pidls.Count;
  }
}
'@

if ($Mode -eq 'list') {
  $o = [DesktopIcons]::Origin()
  @{ autoArrange = [DesktopIcons]::AutoArrange(); origin = @{ x = $o.x; y = $o.y }; icons = @([DesktopIcons]::List()) } | ConvertTo-Json -Depth 4 -Compress
} else {
  $json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd()))
  $icons = @(ConvertFrom-Json $json | ForEach-Object { $_ })
  $moved = [DesktopIcons]::Set([string[]]@($icons.key), [int[]]@($icons.x), [int[]]@($icons.y))
  @{ moved = $moved } | ConvertTo-Json -Compress
}
