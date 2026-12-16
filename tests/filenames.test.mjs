import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeExtension, replaceExtension, previewNames } from '../shared/filenames.js';

test('empty suffix keeps exact source names, including case and multipart extensions', () => {
  for (const name of ['课件_047.tar', '课程.TXT', 'archive.tar.gz', '.hidden', '没有后缀']) {
    assert.equal(replaceExtension(name), name);
    assert.equal(replaceExtension(name, '  '), name);
  }
});
test('suffix override replaces the final component or appends when no extension exists', () => {
  assert.equal(normalizeExtension(' 7z '), '.7z');
  assert.equal(normalizeExtension('.ZIP'), '.ZIP');
  assert.equal(replaceExtension('课件.abc', '.7z'), '课件.7z');
  assert.equal(replaceExtension('没有后缀', 'zip'), '没有后缀.zip');
  assert.equal(replaceExtension('.hidden', '7z'), '.hidden.7z');
  assert.equal(replaceExtension('file.', 'zip'), 'file.zip');
  assert.equal(replaceExtension('课程.abc', 'tar.gz'), '课程.tar.gz');
  assert.equal(replaceExtension('archive.tar.gz', 'zip'), 'archive.tar.zip');
});
test('rejects invalid suffixes, overlong filenames, and collisions after renaming', () => {
  for (const value of [
    '.',
    '..zip',
    '../7z',
    'a/b',
    'a\\b',
    'bad ext',
    '7z?x=1',
    '<script>',
    'a'.repeat(41),
    null,
    7,
  ]) {
    assert.throws(() => normalizeExtension(value));
  }
  assert.throws(() => replaceExtension('a'.repeat(255), '7z'), /255/);
  assert.throws(() => previewNames(['课件.abc', '课件.txt'], '7z'), /重名/);
  assert.equal(previewNames(['课件.abc', '课件.txt'], '').length, 2);
});
