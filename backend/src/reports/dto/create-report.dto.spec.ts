import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateReportDto } from './create-report.dto.js';

describe('CreateReportDto', () => {
  it('accepts "Spam" and "AI-generated" without details', async () => {
    for (const reason of ['Spam', 'AI-generated'] as const) {
      const dto = plainToInstance(CreateReportDto, { reason, postId: 1 });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    }
  });

  it('accepts "Spam" even if details text is sent (service will store null)', async () => {
    const dto = plainToInstance(CreateReportDto, {
      reason: 'Spam',
      details: 'Extra note that should be ignored',
      postId: 1,
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('accepts "Other" with valid details (5 to 300 trimmed chars)', async () => {
    const dto = plainToInstance(CreateReportDto, {
      reason: 'Other',
      details: '  Misleading price listed on this item.  ',
      postId: 1,
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
    expect(dto.details).toBe('Misleading price listed on this item.');
  });

  it('rejects "Other" with no details', async () => {
    const dto = plainToInstance(CreateReportDto, {
      reason: 'Other',
      postId: 1,
    });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'details')).toBe(true);
  });

  it('rejects "Other" with 3 characters', async () => {
    const dto = plainToInstance(CreateReportDto, {
      reason: 'Other',
      details: 'abc',
      postId: 1,
    });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'details')).toBe(true);
  });

  it('rejects "Other" with 301 characters', async () => {
    const dto = plainToInstance(CreateReportDto, {
      reason: 'Other',
      details: 'a'.repeat(301),
      postId: 1,
    });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'details')).toBe(true);
  });

  it('rejects a missing reason', async () => {
    const dto = plainToInstance(CreateReportDto, { postId: 1 });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'reason')).toBe(true);
  });

  it('rejects a made-up reason', async () => {
    const dto = plainToInstance(CreateReportDto, {
      reason: 'Just annoying',
      postId: 1,
    });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'reason')).toBe(true);
  });
});
