import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Request, Response } from 'express';
import User from '../models/User';
import router from './users';

jest.mock('../models/User', () => ({
  __esModule: true,
  default: {
    findById: jest.fn(),
  },
}));

const mockedUser = User as unknown as {
  findById: jest.Mock;
};

const getRouteHandler = (path: string, method: 'get' | 'put') => {
  const layer = (router as any).stack.find(
    (entry: any) => entry.route?.path === path && entry.route.methods[method]
  );
  if (!layer) {
    throw new Error(`${method.toUpperCase()} ${path} route not found`);
  }
  const handlers = layer.route.stack;
  return handlers[handlers.length - 1].handle as (req: Request, res: Response) => Promise<void>;
};

const createMockRes = () => {
  const res: any = {
    statusCode: 200,
    body: null,
    status: jest.fn((code: number) => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn((payload: unknown) => {
      res.body = payload;
      return res;
    }),
  };
  return res;
};

describe('users location & location-permission routes', () => {
  beforeEach(() => {
    mockedUser.findById.mockReset();
  });

  it('GET /:id/location returns unknown permission when user has no saved location or permission', async () => {
    const handler = getRouteHandler('/:id/location', 'get');
    mockedUser.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({
        location: undefined,
        prayerPush: undefined,
        locationPermission: 'unknown',
      }),
    });

    const req = {
      params: { id: 'user-1' },
      user: { userId: 'user-1', role: 'user' },
    } as unknown as Request;
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.location).toBeNull();
    expect(res.body.locationPermission).toBe('unknown');
  });

  it('PUT /:id/location saves coordinates, mode=gps, and sets locationPermission=granted', async () => {
    const handler = getRouteHandler('/:id/location', 'put');
    const mockUserDoc: any = {
      prayerPush: {},
      markModified: jest.fn(),
      save: jest.fn().mockResolvedValue(undefined),
    };
    mockedUser.findById.mockResolvedValue(mockUserDoc);

    const req = {
      params: { id: 'user-1' },
      user: { userId: 'user-1', role: 'user' },
      body: {
        latitude: 17.385,
        longitude: 78.4867,
        city: 'Hyderabad',
        country: 'India',
        mode: 'gps',
      },
    } as unknown as Request;
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(mockUserDoc.locationPermission).toBe('granted');
    expect(mockUserDoc.location.mode).toBe('gps');
    expect(res.body.locationPermission).toBe('granted');
    expect(res.body.location.mode).toBe('gps');
    expect(mockUserDoc.save).toHaveBeenCalled();
  });

  it('PUT /:id/location-permission persists denied state without requiring coordinates', async () => {
    const handler = getRouteHandler('/:id/location-permission', 'put');
    const mockUserDoc: any = {
      save: jest.fn().mockResolvedValue(undefined),
    };
    mockedUser.findById.mockResolvedValue(mockUserDoc);

    const req = {
      params: { id: 'user-1' },
      user: { userId: 'user-1', role: 'user' },
      body: { permission: 'denied' },
    } as unknown as Request;
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(mockUserDoc.locationPermission).toBe('denied');
    expect(res.body.locationPermission).toBe('denied');
    expect(mockUserDoc.save).toHaveBeenCalled();
  });
});

