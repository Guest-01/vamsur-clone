import { expect, it } from 'vitest';
import { renderSize } from '../src/config/renderSize';

it('has one canvas pixel per physical pixel of the covered area', () => {
  expect(renderSize(1920, 1080, 1)).toEqual({ width: 1920, height: 1080 });
  expect(renderSize(2560, 1300, 1)).toEqual({ width: 2560, height: 1300 });
  expect(renderSize(844, 390, 3)).toEqual({ width: 2532, height: 1170 }); // phone
  expect(renderSize(1536, 730, 1.25)).toEqual({ width: 1921, height: 913 }); // 125% scaling
});

it('keeps the aspect between 16:9 and 21:9, inside the window', () => {
  expect(renderSize(1024, 768, 1)).toEqual({ width: 1024, height: 576 });
  expect(renderSize(3000, 1000, 1)).toEqual({ width: 2333, height: 1000 });
});

it('stays usable for huge and for zero-sized windows', () => {
  expect(renderSize(7680, 4320, 1)).toEqual({ width: 3840, height: 2160 });
  const none = renderSize(0, 0, 1);
  expect(none.width).toBeGreaterThan(0);
  expect(none.height).toBeGreaterThan(0);
});
