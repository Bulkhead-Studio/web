/**
 * Entry. Nothing starts before the stylesheets are in.
 * WHY: Safari runs module scripts without waiting for them, and everything here measures styled elements and reads its colours
 * from CSS. Started early, it paints black flags on a first visit, and Chrome, which does wait, never shows it.
 */
import { start } from './trip.js';

const late = [...document.querySelectorAll('link[rel="stylesheet"]')].filter((link) => !link.sheet);
Promise.all(late.map((link) => new Promise((loaded) => link.addEventListener('load', loaded)))).then(start);
