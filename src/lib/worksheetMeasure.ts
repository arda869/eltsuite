export type PaperComponentMeasure = { id: string; page: number; kind: string; x: number; y: number; width: number; height: number; overflowMm: number; fontPt?: number; overlap?: string; missingImage?: boolean };
export type PaperPageMeasure = { page: number; audience: 'learner' | 'worksheet' | 'teacher' | 'cutout'; label: string; freeMm: number; components: PaperComponentMeasure[] };
export type WorksheetMeasure = { type: 'eltsuite-worksheet-measure'; id: string; pages: PaperPageMeasure[]; fontsReady: boolean };

/** Runs inside the same paginated document used for the PDF, after fonts and images settle. */
export function worksheetMeasurementScript(reportId?: string): string {
  return `
    // Explicit positions retain a space in the text flow and are checked for collisions below.
    Array.prototype.slice.call(pagesEl.querySelectorAll('.ws-picture[data-placement]')).forEach(function (image) {
      var placement; try { placement = JSON.parse(image.dataset.placement); } catch (_) { return; }
      if (placement.xMm == null || placement.yMm == null) return;
      var current = image.closest('.page');
      var learnerPages = Array.prototype.slice.call(pagesEl.querySelectorAll('.page:not(.key-page):not(.ws-sheet)'));
      var target = placement.page ? learnerPages[placement.page - 1] : current;
      // A requested later page is a real worksheet page with the same header and footer.
      while (!target && placement.page && learnerPages.length < placement.page) {
        var added = newPage('band-main')[0].closest('.page'); learnerPages.push(added); target = learnerPages[placement.page - 1];
      }
      if (!target) return;
      var space = document.createElement('span'); space.className = 'ws-placement-space';
      space.style.cssText = 'display:inline-block;width:' + placement.widthMm + 'mm;height:' + placement.heightMm + 'mm';
      image.replaceWith(space); target.appendChild(image);
      image.classList.add('ws-positioned');
      image.style.position = 'absolute'; image.style.left = placement.xMm + 'mm'; image.style.top = placement.yMm + 'mm';
      image.style.width = placement.widthMm + 'mm'; image.style.maxWidth = 'none'; image.style.margin = '0';
    });
    ${reportId ? `
    var measuredPages = Array.prototype.slice.call(pagesEl.querySelectorAll('.page')).map(function (page, index) {
      var pageBox = page.getBoundingClientRect(), land = page.classList.contains('land'), mm = pageBox.width / (land ? 297 : 210);
      // The least room above: under the header band, or a worksheet's own small margin.
      var headBand = page.querySelector('.band'), topMm = headBand ? headBand.getBoundingClientRect().height / mm : 4;
      var columns = page.querySelectorAll('.col'), body = Array.prototype.slice.call(page.querySelectorAll('.cols')).pop();
      var bodyBox = body ? body.getBoundingClientRect() : pageBox;
      var components = [];
      function measure(element, id, kind) {
        if (!element.textContent.trim() && element.querySelector('.ws-placement-space') && !element.querySelector('img')) return;
        var box = element.getBoundingClientRect(), column = element.closest('.col'), bound = column ? column.getBoundingClientRect() : bodyBox;
        var bottom = Math.min(bound.bottom, pageBox.bottom - 12 * mm), left = pageBox.left + 12 * mm, right = pageBox.right - 12 * mm;
        var overflow = Math.max(0, box.bottom - bottom, box.right - right, left - box.left, pageBox.top + topMm * mm - box.top) / mm;
        var text = element.textContent.trim(), font = text ? parseFloat(getComputedStyle(element).fontSize) * .75 : undefined;
        var result = {id: id, page: index + 1, kind: kind, x: (box.left - pageBox.left) / mm, y: (box.top - pageBox.top) / mm, width: box.width / mm, height: box.height / mm, overflowMm: overflow};
        if (font && kind === 'text') result.fontPt = font;
        if (kind === 'image') result.missingImage = Array.prototype.some.call(element.querySelectorAll('img'), function(img) { return !img.complete || !img.naturalWidth; });
        components.push(result); return result;
      }
      Array.prototype.forEach.call(page.querySelectorAll('.unit'), function(unit, unitIndex) {
        var base = unit.dataset.componentId || 'page-' + (index + 1) + '-task-' + (unitIndex + 1);
        var blocks = unit.querySelectorAll('.ex-body > *');
        if (!blocks.length) measure(unit, base, 'block');
        Array.prototype.forEach.call(blocks, function(block, blockIndex) { measure(block, block.dataset.componentId || base + '-block-' + (blockIndex + 1), /^(P|LI|TD)$/.test(block.tagName) ? 'text' : 'block'); });
      });
      Array.prototype.forEach.call(page.querySelectorAll('.ws-picture'), function(picture, imageIndex) { measure(picture, picture.dataset.componentId || 'page-' + (index + 1) + '-image-' + (imageIndex + 1), 'image'); });
      Array.prototype.forEach.call(page.querySelectorAll('.pa-sheet, .pa-board, .pa-free, .pa-ct, .pa-grid, .pa-cut-grid, .cut-grid'), function(part, partIndex) { measure(part, part.dataset.componentId || 'page-' + (index + 1) + '-activity-' + (partIndex + 1), 'activity'); });
      // Only positioned images can collide with the natural text layout.
      Array.prototype.forEach.call(page.querySelectorAll('.ws-positioned'), function(picture) {
        var own = components.find(function(c) { return c.id === picture.dataset.componentId && c.kind === 'image'; });
        if (!own) return;
        var clearance = Number(JSON.parse(picture.dataset.placement).clearanceMm) || 0;
        var collision = components.find(function(c) { return c !== own && c.kind !== 'image' && c.width > 0 && c.height > 0 && own.x < c.x + c.width + clearance && own.x + own.width + clearance > c.x && own.y < c.y + c.height + clearance && own.y + own.height + clearance > c.y; });
        if (collision) own.overlap = collision.id;
      });
      var last = components.reduce(function(max, c) { return Math.max(max, c.y + c.height); }, (bodyBox.top - pageBox.top) / mm);
      var audience = page.classList.contains('key-page') ? 'teacher' : page.classList.contains('cut-page') ? 'cutout' : page.classList.contains('ws-sheet') ? 'worksheet' : 'learner';
      var label = Array.prototype.map.call(page.querySelectorAll('.ws-band'), function(head) { return head.querySelector('.wsh-no').textContent.trim() + ' · ' + head.querySelector('h1').textContent.trim(); }).filter(function(text, at, all) { return all.indexOf(text) === at; }).join(', ');
      return {page: index + 1, audience: audience, label: label ? label.slice(0, 100) : audience === 'teacher' ? 'Teacher key' : audience === 'cutout' ? 'Cards to cut out' : 'Learner worksheet', freeMm: Math.max(0, (bodyBox.bottom - pageBox.top) / mm - last), components: components};
    });
    parent.postMessage({type:'eltsuite-worksheet-measure',id:${JSON.stringify(reportId).replace(/</g, '\\u003c')},pages:measuredPages,fontsReady:!document.fonts || document.fonts.status === 'loaded' && document.fonts.check('400 10pt Fraunces') && document.fonts.check('700 10pt Karla')}, '*');
    ` : ''}
  `;
}
