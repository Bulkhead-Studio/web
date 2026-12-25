/**
 * What is printed on the pilot flag: the Agent OS page, as markup, and its Copy button.
 *
 * WHY a module of its own: /agent-os is rendered from here at build time, and the home page prints it only when someone opens
 * it. Instructions for AI agents, hidden in the source of a page about something else, would look like an attack to anything
 * that reads it.
 * INVARIANT: the text of .prompt is data/agent-os-prompt.txt, character for character. Copy takes it from the page.
 */
import PROMPT from '../data/agent-os-prompt.txt?raw';
import { AGENT_OS_URL } from '../data/vessels';

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// The titles of the prompt's three phases are bold, so its shape can be scanned. Odd pieces are titles.
const PRINTED = PROMPT.split(/^(\d\. [^:(\n]+?)(?= \(|:)/m)
  .map((piece, i) => (i % 2 ? `<b>${escape(piece)}</b>` : escape(piece)))
  .join('');

export const markup = (heading) => `
<div class="white">
  <${heading} class="agent-name" id="agent-name" tabindex="-1">Agent OS</${heading}>
  <p class="statement">One setup for all your coding agents.</p>
  <p class="beats">It looks at how you work, interviews you, and changes nothing until you say so.</p>
  <div class="prompt" tabindex="0" role="region" aria-label="The prompt">${PRINTED}</div>
  <div class="agent-foot">
    <a class="way-home" href="/" data-turn="home"><span>Bulkhead </span><span>Studio</span></a>
    <p>Free and open source. <a href="${AGENT_OS_URL}" target="_blank" rel="noopener noreferrer">Source</a></p>
  </div>
</div>
<button type="button" class="copy" hidden><span class="face"><span class="word">Copy</span> <span class="then"></span></span></button>
<p class="vh" role="status"></p>`;

/** Bring the button to life. onCopy(keyed) hears every press. */
export function equip(page, onCopy) {
  const [copy, word, then, status, prompt] = ['.copy', '.word', '.then', '[role=status]', '.prompt'].map((s) => page.querySelector(s));
  let undo = 0;
  copy.hidden = false;                                     // it is of no use without this script

  function say(state, big, small = '') {
    clearTimeout(undo);
    copy.classList.toggle('copied', state === 'copied');
    copy.classList.toggle('failed', state === 'failed');
    word.textContent = big;
    then.textContent = small;
    status.textContent = state ? `${big} ${small}`.trim() : '';
    if (state === 'copied') undo = setTimeout(reset, 9000);
  }
  const reset = () => say('', 'Copy');
  const done = () => say('copied', 'Copied.', 'Paste it into your agent.');

  async function put(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
    const had = document.activeElement, t = document.createElement('textarea');
    t.value = text;
    t.readOnly = true;
    t.className = 'vh';
    t.style.setProperty('white-space', 'pre');             // or the indents would be lost on the way
    page.append(t);
    t.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    t.remove();
    had?.focus?.({ preventScroll: true });
    return ok;
  }

  copy.addEventListener('click', async (e) => {
    onCopy(!e.detail);
    if (await put(prompt.textContent)) return done();
    say('failed', `Press ${/Mac|iP/.test(navigator.platform) ? 'Cmd' : 'Ctrl'}+C`);
    getSelection().selectAllChildren(prompt);
  });
  document.addEventListener('copy', () => copy.classList.contains('failed') && done()); // they pressed it: now it is true
  document.addEventListener('turn', reset);
}
