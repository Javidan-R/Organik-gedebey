import { parsePaginationParams } from '../validation';

test('page-based API pagination derives the SQL offset', () => {
  expect(parsePaginationParams(new URLSearchParams('page=3&limit=20')))
    .toEqual({ page: 3, limit: 20, offset: 40 });
});

test('explicit offsets retain precedence and existing bounds', () => {
  expect(parsePaginationParams(new URLSearchParams('page=3&limit=20&offset=0')))
    .toEqual({ page: 3, limit: 20, offset: 0 });
  expect(parsePaginationParams(new URLSearchParams('page=-1&limit=1000&offset=20000')))
    .toEqual({ page: 1, limit: 100, offset: 10000 });
});
