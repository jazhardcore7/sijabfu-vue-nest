import { resolveSatker } from './satker';

describe('FR-SATKER-4 satker resolution', () => {
  it.each([
    [{ satkerKode: '0000' }, { satkerKode: '0000', satkerTipe: 'pusat', provinsiKode: null }],
    [{ satkerKode: '3200' }, { satkerKode: '3200', satkerTipe: 'provinsi', provinsiKode: '32' }],
    [{ satkerKode: ' 3273 ' }, { satkerKode: '3273', satkerTipe: 'kabkota', provinsiKode: '32' }],
    // An explicit type wins
    [
      { satkerTipe: 'kabkota', satkerKode: '3200' },
      { satkerKode: '3200', satkerTipe: 'kabkota', provinsiKode: '32' },
    ],
    [{}, {}],
    [{ satkerTipe: '', satkerKode: '  ', provinsiKode: null }, {}],
    [{ satkerTipe: 'lainnya', satkerKode: 'abc', provinsiKode: 'x' }, {}],
    [{ satkerTipe: 'toString' }, {}],
  ])('%j gives %j', (source, expected) => {
    expect(resolveSatker(source)).toEqual(expected);
  });
});
