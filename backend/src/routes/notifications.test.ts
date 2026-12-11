import { afterEach, describe, expect, it, jest } from '@jest/globals';
import router, { deriveNotificationStatus, mergeHeartbeatDevice, parsePreviousDaysCutoffDate } from './notifications';
import UserNotification from '../models/UserNotification';

describe('notification device presence', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('creates a tokenless device shell from the first heartbeat', () => {
        const heartbeatAt = new Date('2026-08-21T12:00:00.000Z');

        const devices = mergeHeartbeatDevice([], {
            deviceId: 'device-1',
            permission: 'granted',
            capability: {
                supportsWebPush: true,
                isIOS: false,
                isStandalone: true,
            },
            heartbeatAt,
            visibilityState: 'visible',
            isOnline: true,
        });

        expect(devices).toHaveLength(1);
        expect(devices[0]).toMatchObject({
            deviceId: 'device-1',
            permission: 'granted',
            supportsWebPush: true,
            visibilityState: 'visible',
            lastSeenAt: heartbeatAt,
            lastActiveAt: heartbeatAt,
        });
        expect(devices[0]?.token).toBeUndefined();
    });

    it('preserves an existing push token when heartbeat metadata is updated', () => {
        const devices = mergeHeartbeatDevice([
            {
                deviceId: 'device-1',
                token: 'fcm-token',
                permission: 'default',
                supportsWebPush: false,
                updatedAt: new Date('2026-08-21T11:00:00.000Z'),
            },
        ], {
            deviceId: 'device-1',
            permission: 'granted',
            capability: {
                supportsWebPush: true,
                isIOS: false,
                isStandalone: true,
            },
            heartbeatAt: new Date('2026-08-21T12:00:00.000Z'),
            visibilityState: 'visible',
            isOnline: true,
        });

        expect(devices).toHaveLength(1);
        expect(devices[0]?.token).toBe('fcm-token');
        expect(devices[0]?.permission).toBe('granted');
    });

    it('reports push readiness independently from recent activity', () => {
        const now = new Date('2026-08-21T12:00:00.000Z');
        jest.spyOn(Date, 'now').mockReturnValue(now.getTime());

        const activeWithoutPush = deriveNotificationStatus({
            notificationPermission: 'granted',
            notificationDevices: [{
                deviceId: 'active-device',
                token: '',
                permission: 'granted',
                supportsWebPush: true,
                lastSeenAt: new Date(now.getTime() - 30_000),
                lastActiveAt: new Date(now.getTime() - 30_000),
                updatedAt: new Date(now.getTime() - 30_000),
            }],
        });
        expect(activeWithoutPush.hasValidNotificationDevice).toBe(false);
        expect(activeWithoutPush.isActive).toBe(true);
        expect(activeWithoutPush.isRecentlySeen).toBe(true);

        const backgroundPushReady = deriveNotificationStatus({
            notificationPermission: 'granted',
            notificationDevices: [{
                deviceId: 'background-device',
                token: 'fcm-token',
                permission: 'granted',
                supportsWebPush: true,
                lastSeenAt: new Date(now.getTime() - 10 * 60_000),
                lastActiveAt: new Date(now.getTime() - 10 * 60_000),
                updatedAt: new Date(now.getTime() - 10 * 60_000),
            }],
        });
        expect(backgroundPushReady.hasValidNotificationDevice).toBe(true);
        expect(backgroundPushReady.isActive).toBe(false);
        expect(backgroundPushReady.isRecentlySeen).toBe(true);
    });
});

describe('previous-days notification clearing', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('parses and clamps cutoff timestamps safely', () => {
        const now = new Date('2026-12-11T19:00:00.000Z');

        const defaultCutoff = parsePreviousDaysCutoffDate(undefined, now);
        expect(defaultCutoff?.getTime()).toBe(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime());

        const validPastCutoff = parsePreviousDaysCutoffDate('2026-12-11T18:30:00.000Z', now);
        expect(validPastCutoff?.toISOString()).toBe('2026-12-11T18:30:00.000Z');

        const clampedFutureCutoff = parsePreviousDaysCutoffDate('2026-12-20T00:00:00.000Z', now);
        expect(clampedFutureCutoff?.toISOString()).toBe(now.toISOString());

        expect(parsePreviousDaysCutoffDate('not-a-timestamp', now)).toBeNull();
    });

    it('registers DELETE /history/previous-days before DELETE /history/:id and deletes only pre-cutoff rows', async () => {
        const deleteLayers = router.stack.filter(
            (layer: any) => layer.route?.methods?.delete
        );
        const prevDaysIdx = deleteLayers.findIndex(
            (layer: any) => layer.route.path === '/history/previous-days'
        );
        const byIdIdx = deleteLayers.findIndex(
            (layer: any) => layer.route.path === '/history/:id'
        );

        expect(prevDaysIdx).toBeGreaterThanOrEqual(0);
        expect(byIdIdx).toBeGreaterThan(prevDaysIdx);

        const handler = deleteLayers[prevDaysIdx].route.stack[deleteLayers[prevDaysIdx].route.stack.length - 1].handle;
        const deleteManySpy = jest
            .spyOn(UserNotification, 'deleteMany')
            .mockResolvedValue({ deletedCount: 4 } as any);

        const req: any = {
            user: { userId: 'user-123' },
            query: { before: '2026-12-11T00:00:00.000Z' },
            body: {},
        };
        const res: any = {
            statusCode: 200,
            payload: null,
            status(code: number) {
                this.statusCode = code;
                return this;
            },
            json(body: any) {
                this.payload = body;
                return this;
            },
        };

        await handler(req, res);

        expect(deleteManySpy).toHaveBeenCalledWith({
            userId: 'user-123',
            createdAt: { $lt: new Date('2026-12-11T00:00:00.000Z') },
        });
        expect(res.statusCode).toBe(200);
        expect(res.payload).toEqual({
            status: 'success',
            data: {
                deletedCount: 4,
                before: '2026-12-11T00:00:00.000Z',
            },
        });

        const badReq: any = {
            user: { userId: 'user-123' },
            query: { before: 'invalid-date' },
            body: {},
        };
        const badRes: any = {
            statusCode: 200,
            payload: null,
            status(code: number) {
                this.statusCode = code;
                return this;
            },
            json(body: any) {
                this.payload = body;
                return this;
            },
        };

        await handler(badReq, badRes);
        expect(badRes.statusCode).toBe(400);
        expect(deleteManySpy).toHaveBeenCalledTimes(1);
    });
});
