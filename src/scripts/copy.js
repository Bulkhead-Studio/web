/** The Copy button on /agent-os. Without this script it stays hidden, and the prompt can be selected by hand. */
const [button, status, prompt] = ['.copy', '[role=status]', '.prompt'].map((s) => document.querySelector(s));
let undo = 0;
button.hidden = false;

function copied() {
  clearTimeout(undo);
  status.textContent = 'Copied. Paste it into your agent.';
  undo = setTimeout(() => (status.textContent = ''), 9000);
}
button.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(prompt.textContent);
    copied();
  } catch {                                                 // no permission: select it, and let them press the keys
    getSelection().selectAllChildren(prompt);
    clearTimeout(undo);
    status.textContent = `Selected. Press ${/Mac|iP/.test(navigator.platform) ? 'Cmd' : 'Ctrl'}+C.`;
    document.addEventListener('copy', copied, { once: true });
  }
});
