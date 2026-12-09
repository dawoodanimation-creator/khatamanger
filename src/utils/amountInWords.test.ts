import { describe, expect, it } from 'vitest';
import { amountInWords, integerInWords } from './amountInWords';

describe('amountInWords', () => {
  it('handles zero, one and teens', () => {
    expect(integerInWords(0)).toBe('Zero');
    expect(amountInWords(100)).toBe('One Rupee Only');
    expect(integerInWords(15)).toBe('Fifteen');
  });
  it('uses lakh and crore grouping', () => {
    expect(integerInWords(125000)).toBe('One Lakh Twenty-Five Thousand');
    expect(integerInWords(10_000_000)).toBe('One Crore');
    expect(integerInWords(12_34_56_789)).toBe('Twelve Crore Thirty-Four Lakh Fifty-Six Thousand Seven Hundred Eighty-Nine');
  });
  it('formats rupees and paisa', () => {
    expect(amountInWords(460000)).toBe('Four Thousand Six Hundred Rupees Only');
    expect(amountInWords(19880050)).toBe('One Lakh Ninety-Eight Thousand Eight Hundred Rupees and Fifty Paisa Only');
  });
});
