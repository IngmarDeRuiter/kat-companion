// Venstertje "Naam geven": naam invullen en opslaan (Enter = opslaan, Escape = annuleren).
(async () => {
  const input = document.getElementById('naam');
  input.value = await window.nameApi.get();
  input.focus();
  input.select();

  document.getElementById('form').addEventListener('submit', (e) => {
    e.preventDefault();
    window.nameApi.save(input.value);
  });
  document.getElementById('annuleer').addEventListener('click', () => window.nameApi.cancel());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.nameApi.cancel(); });
})();
