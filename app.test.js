import test from 'node:test';
import assert from 'node:assert/strict';

test('editing every input invalidates results, selection, and prepared exports', async () => {
  class Element {
    constructor(tag = 'div') {
      this.tag = tag;
      this.children = [];
      this.dataset = {};
      this.attributes = {};
      this.listeners = {};
      this.value = '';
      this.disabled = false;
      this.textContent = '';
    }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    setAttribute(name, value) { this.attributes[name] = value; }
    removeAttribute(name) { delete this.attributes[name]; }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    dispatch(name) { this.listeners[name]?.({ currentTarget: this }); }
    querySelectorAll(selector) {
      const tags = selector.split(',').map(part => part.trim());
      const found = [];
      for (const child of this.children) {
        if (tags.includes(child.tag)) found.push(child);
        if (child.querySelectorAll) found.push(...child.querySelectorAll(selector));
      }
      return found;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0]; }
    focus() {}
    scrollIntoView() {}
  }
  const context = {
    font: '',
    measureText(text) { return { width: text.length * 10 }; },
    scale() {}, fillRect() {}, strokeRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, fillText() {}
  };
  const elements = new Map();
  const document = {
    documentElement: new Element('html'),
    body: new Element('body'),
    fonts: { load: async () => [{ status: 'loaded' }] },
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    },
    querySelectorAll() { return []; },
    createTextNode(text) { return { textContent: text }; },
    createElement(tag) {
      if (tag === 'canvas') return {
        getContext: () => context,
        toBlob: callback => callback(new Blob(['image'], { type: 'image/jpeg' }))
      };
      return new Element(tag);
    }
  };
  const previous = globalThis.document;
  globalThis.document = document;
  try {
    await import('./app.js');
    const get = id => document.getElementById(id);
    get('load').dispatch('click');
    for (const key of ['role', 'netCases', 'hpCases', 'lifeAfyp', 'generalNsc', 'persistency']) {
      get('calculate').dispatch('click');
      await new Promise(resolve => setTimeout(resolve, 400));
      assert.equal(get('jpg').disabled, false, `prepared image before ${key} edit`);
      const input = get('inputs').querySelectorAll('input, select').find(item => item.dataset.index === '0' && item.dataset.field === key);
      assert.ok(input, key);
      input.dispatch('input');
      assert.equal(get('results').children.length, 0);
      assert.equal(get('selection').children.length, 0);
      for (const id of ['csv', 'jpg', 'share', 'select-all', 'clear-selection']) assert.equal(get(id).disabled, true, id);
    }
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});
