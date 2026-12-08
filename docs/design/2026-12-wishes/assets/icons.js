// One icon set for the boards: 24px grid, 1.7 stroke, round caps (the same drawing rules as
// src/components/UiIcon.tsx). Use <svg class="i"><use href="#i-name"/></svg>.
(() => {
  const P = {
    close: 'M6 6l12 12M18 6L6 18',
    popout: 'M14 4h6v6M20 4l-8 8M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4',
    popin: 'M10 20H4v-6M4 20l8-8M6 10V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-4',
    files: 'M4 5a1 1 0 0 1 1-1h5l2 2h7a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z',
    outline: 'M5 6h14M8 10h11M8 14h11M5 18h14',
    search: 'M11 4a7 7 0 1 1 0 14a7 7 0 0 1 0-14zM16.5 16.5L20 20',
    replace: 'M4 7h11l-3-3M20 17H9l3 3',
    at: 'M16 12a4 4 0 1 1-8 0a4 4 0 0 1 8 0zM16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1',
    problems: 'M12 3l9.5 16.5h-19zM12 10v4M12 17.2v.1',
    help: 'M12 21a9 9 0 1 1 0-18a9 9 0 0 1 0 18zM9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2-2.4 3.6M12 17v.1',
    format: 'M4 6h16M8 10h12M8 14h12M4 18h16',
    wrap: 'M4 6h16M4 12h13a3 3 0 0 1 0 6h-4l2-2m-2 2l2 2M4 18h5',
    undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
    redo: 'M15 14l5-5l-5-5M20 9H10a6 6 0 0 0 0 12h3',
    preview: 'M2.5 12s3.5-7 9.5-7s9.5 7 9.5 7s-3.5 7-9.5 7s-9.5-7-9.5-7zM12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6z',
    split: 'M4 5h16v14H4zM12 5v14',
    sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    chevr: 'M9 6l6 6l-6 6', chevd: 'M6 9l6 6l6-6', chevl: 'M15 6l-6 6l6 6',
    fold: 'M7 10l5 5l5-5',
    goto: 'M4 12h12M12 6l6 6l-6 6M20 5v14',
    command: 'M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z',
    task: 'M8 4h8l1 2h2v15H5V6h2zM9 12l2 2l4-4',
    minimap: 'M5 4h14v16H5zM8 8h6M8 11h8M8 14h5M8 17h7',
    copy: 'M9 9h11v11H9zM5 15V4h11',
    play: 'M8 5v14l11-7z', pause: 'M8 5h3v14H8zM13 5h3v14h-3z', next: 'M6 5v14l9-7zM18 5v14',
    timer: 'M12 21a8 8 0 1 0 0-16a8 8 0 0 0 0 16zM12 9v4l2.5 2M10 3h4',
    users: 'M9 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4.5-6.5',
    eye: 'M2.5 12s3.5-7 9.5-7s9.5 7 9.5 7s-3.5 7-9.5 7s-9.5-7-9.5-7zM12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6z',
    print: 'M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z',
    image: 'M4 5h16v14H4zM4 16l5-5l4 4l3-3l4 4M15.5 9.5v.1',
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
    dots: 'M5 12h.1M12 12h.1M19 12h.1',
    warn: 'M12 3l9.5 16.5h-19zM12 10v4M12 17.2v.1',
    info: 'M12 21a9 9 0 1 1 0-18a9 9 0 0 1 0 18zM12 11v6M12 7.5v.1',
    upload: 'M12 16V4M7 9l5-5l5 5M4 16v4h16v-4',
    refresh: 'M20 11a8 8 0 0 0-14.7-4.3L4 8M4 4v4h4M4 13a8 8 0 0 0 14.7 4.3L20 16M20 20v-4h-4',
    lock: 'M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    send: 'M4 12l16-8l-6 16l-3-7z',
    folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
    book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
    mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
    flag: 'M5 21V4M5 4h11l-2 4l2 4H5',
    dice: 'M5 5h14v14H5zM9 9h.1M15 15h.1M15 9h.1M9 15h.1M12 12h.1',
    grip: 'M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1',
    star: 'M12 3.5l2.6 5.4l5.9.8l-4.3 4.1l1 5.9L12 17l-5.2 2.7l1-5.9L3.5 9.7l5.9-.8z',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    globe: 'M12 21a9 9 0 1 1 0-18a9 9 0 0 1 0 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z',
    calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    sliders: 'M4 7h10M18 7h2M4 17h4M12 17h8M14 4v6M8 14v6',
    bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
    pdf: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h1.5a1.5 1.5 0 0 1 0 3H9zm0 0v5',
    person: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
    crop: 'M6 2v16h16M2 6h16v16',
    ruler: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
    compare: 'M12 3v18M5 7h4M5 12h4M5 17h4M15 7h4M15 12h4M15 17h4',
    zoom: 'M11 4a7 7 0 1 1 0 14a7 7 0 0 1 0-14zM16.5 16.5L20 20M8 11h6M11 8v6',
  };
  const s = Object.entries(P).map(([k, d]) => `<symbol id="i-${k}" viewBox="0 0 24 24"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></symbol>`).join('');
  const el = document.createElement('div');
  el.style.display = 'none';
  el.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${s}</svg>`;
  document.body.prepend(el);
  const css = document.createElement('style');
  css.textContent = 'svg.i{width:18px;height:18px;flex:none;vertical-align:middle} svg.i.s{width:15px;height:15px} svg.i.l{width:22px;height:22px}';
  document.head.append(css);
})();
