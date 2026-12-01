const paths = {
  any: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  heritage: '<path d="m3 9 9-5 9 5M4 10h16M6 10v8m4-8v8m4-8v8m4-8v8M3 20h18"/>',
  culture: '<path d="M12 4a8 8 0 1 0 0 16h1a1.5 1.5 0 0 0 1-2.6 1.4 1.4 0 0 1 1-2.4h2a3 3 0 0 0 3-3 8 8 0 0 0-8-8Z"/><path d="M8 9h.01M12 7.5h.01M16 9h.01M7 13h.01" stroke-width="2.8"/>',
  nature: '<path d="M20 4c0 9-3 14-9 14a5 5 0 0 1-5-5c0-6 6-8 14-9ZM4 20l10-10"/>',
  hiking: '<path d="m3 19 6-11 4 6 2-4 6 9H3Zm4-7 2 2 2-2m3-6 2-3 2 3"/>',
  coast: '<path d="M3 12c2.2 0 2.2-2 4.5-2s2.2 2 4.5 2 2.2-2 4.5-2 2.2 2 4.5 2m-18 5c2.2 0 2.2-2 4.5-2s2.2 2 4.5 2 2.2-2 4.5-2 2.2 2 4.5 2M15 7a2.5 2.5 0 0 1 5 0"/>',
  gardens: '<circle cx="12" cy="12" r="2"/><path d="M10 10c-5-2-1-7 2-4 3-3 7 2 2 4 5-2 7 4 3 5 0 5-6 5-5 0 1 5-5 5-5 0-4-1-2-7 3-5Z"/>',
  villages: '<path d="m3 11 6-5 6 5m-10-1v9h8v-9m2 2 3-3 4 4m-2-2v8h-5M8 19v-4h2v4"/>',
  train: '<rect x="6" y="4" width="12" height="14" rx="3"/><path d="M6 12h12m-9 6-2 3m8-3 2 3M9 15h.01M15 15h.01"/>',
  bus: '<rect x="5" y="4" width="14" height="14" rx="2"/><path d="M5 12h14m-12 6v2m10-2v2M8 15h.01M16 15h.01"/>'
};

export function iconMarkup(name) {
  return `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}

export const featuredThemes = ["coast", "gardens", "hiking", "villages", "culture", "nature", "heritage"];
