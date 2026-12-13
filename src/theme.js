(() => {
 const key = 'casamyg.theme';
 const root = document.documentElement;

 function apply(value) {
  const theme = value === 'night' ? 'night' : 'day';
  root.dataset.theme = theme;
  for (const control of document.querySelectorAll('[data-theme-select]')) {
   control.value = theme;
  }
 }

 let saved;
 try {
  saved = localStorage.getItem(key);
 } catch {
  // The selector also works when the browser blocks local storage.
 }
 apply(saved);

 document.addEventListener('DOMContentLoaded', () => {
  apply(root.dataset.theme);
  for (const control of document.querySelectorAll('[data-theme-select]')) {
   control.addEventListener('change', () => {
    apply(control.value);
    try {
     localStorage.setItem(key, control.value);
    } catch {}
   });
  }
 });

 window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) apply(event.newValue);
 });
})();
