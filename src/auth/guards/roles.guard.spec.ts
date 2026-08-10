import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from '../decorators/roles.decorator';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let getAllAndOverride: jest.MockedFunction<
    (key: unknown, targets: unknown) => unknown
  >;

  function contextWithRole(role: string): ExecutionContext {
    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: { role } }),
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(() => {
    getAllAndOverride = jest.fn<(key: unknown, targets: unknown) => unknown>();
    guard = new RolesGuard({
      getAllAndOverride,
    } as unknown as Reflector);
  });

  it('allows when no roles metadata is set', () => {
    getAllAndOverride.mockReturnValue(undefined);

    expect(guard.canActivate(contextWithRole('USER'))).toBe(true);
    expect(getAllAndOverride).toHaveBeenCalledWith(
      ROLES_KEY,
      expect.any(Array),
    );
  });

  it('allows when user role is in required roles', () => {
    getAllAndOverride.mockReturnValue(['ADMIN']);

    expect(guard.canActivate(contextWithRole('ADMIN'))).toBe(true);
  });

  it('denies when user role is not allowed', () => {
    getAllAndOverride.mockReturnValue(['ADMIN']);

    expect(guard.canActivate(contextWithRole('USER'))).toBe(false);
  });
});
