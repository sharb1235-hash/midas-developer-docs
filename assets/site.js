for (const button of document.querySelectorAll('button[data-copy]')) {
  const target = document.getElementById(button.dataset.copy);
  const feedback = button.parentElement.querySelector('[data-copy-feedback]');
  button.hidden = false;
  button.addEventListener('click', async () => {
    feedback.textContent = '';
    try {
      await navigator.clipboard.writeText(target.textContent);
      feedback.textContent = 'Copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(target);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      target.parentElement.focus();
      feedback.textContent = 'Selected for manual copy';
    }
  });
}
