import { authLocalEnabled } from './env';

describe('authLocalEnabled (FR-AUTH-3)', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it.each([
    [undefined, 'development', true],
    [undefined, 'production', false],
    ['', 'production', false],
    ['true', 'production', true],
    ['1', 'development', true],
    ['false', 'development', false],
    ['0', 'development', false],
  ])('AUTH_LOCAL_ENABLED=%s in %s gives %s', (value, nodeEnv, expected) => {
    delete process.env.AUTH_LOCAL_ENABLED;
    if (value !== undefined) process.env.AUTH_LOCAL_ENABLED = value;
    process.env.NODE_ENV = nodeEnv;

    expect(authLocalEnabled()).toBe(expected);
  });
});
