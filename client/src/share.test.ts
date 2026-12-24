import { expect, test } from 'vitest';
import { sharedIdea } from './share.ts';

const read = (q: Record<string, string>) => sharedIdea(new URLSearchParams(q));

test('a page shared with its name and its address', () => {
  expect(read({ title: 'Cast-iron teapot', url: 'https://shop.example/teapot' })).toEqual({ title: 'Cast-iron teapot', link: 'https://shop.example/teapot' });
});

test('the address comes in the text, as Android browsers send it', () => {
  expect(read({ title: 'Cast-iron teapot', text: 'https://shop.example/teapot?ref=share' })).toEqual({ title: 'Cast-iron teapot', link: 'https://shop.example/teapot?ref=share' });
  expect(read({ text: 'Look at this teapot: https://shop.example/teapot.' })).toEqual({ title: 'Look at this teapot', link: 'https://shop.example/teapot' });
});

test('an address alone, or a name alone', () => {
  expect(read({ text: 'https://shop.example/teapot' })).toEqual({ title: '', link: 'https://shop.example/teapot' });
  expect(read({ title: 'https://shop.example/teapot' })).toEqual({ title: '', link: 'https://shop.example/teapot' });
  expect(read({ title: 'Teapot' })).toEqual({ title: 'Teapot', link: '' });
});

test('nothing usable, an address that is not a web one, a name too long', () => {
  expect(read({})).toBeNull();
  expect(read({ url: 'javascript:alert(1)' })).toBeNull();
  expect(read({ title: 'x'.repeat(300), url: 'https://shop.example/a' })!.title).toHaveLength(120);
});
