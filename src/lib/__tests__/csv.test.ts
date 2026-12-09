import { expect, test } from '@jest/globals';
import { toCsv } from '../csv';
test('csv escaping and formula guard', () => {
  expect(toCsv(['a', 'b'], [['x,y', '=SUM(A1)'], [-5, 'he said "hi"']])).toBe(
    'a,b\r\n"x,y",\'=SUM(A1)\r\n-5,"he said ""hi"""\r\n',
  );
});
