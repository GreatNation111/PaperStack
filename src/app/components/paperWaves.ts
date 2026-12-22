// Each row describes the left edge, two Bézier handles and right edge of a sheet.
export const login = [
  [-1, -1, -1, -1],
  [92, 198, 5, 7],
  [119, 211, 13, 17],
  [142, 224, 52, 52],
  [156, 245, 110, 99],
  [169, 264, 152, 171],
  [186, 286, 180, 206],
  [323, 395, 332, 339],
];
export const colors = [
  ['#0c1048', '#16185c'],
  ['#232578', '#141964'],
  ['#433ade', '#4949fa'],
  ['#696aff', '#64cffe'],
  ['#9376ff', '#9f98ff'],
  ['#ce9bff', '#ffb6ea'],
  ['#151655', '#29267d'],
  ['#fff', '#fff'],
];
export function edge([a, b, c, d]: number[]) {
  return 'M-2 ' + a + ' C135 ' + b + ' 248 ' + c + ' 402 ' + d + ' V860 H-2Z';
}
