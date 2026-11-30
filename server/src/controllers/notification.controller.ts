import { Response } from 'express';
import prisma from '../prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';

export const getNotifications = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user.id;
    const rawLimit = Number(req.query.limit) || 20;
    const limit = Math.min(Math.max(rawLimit, 1), 50);
    const unreadOnly = String(req.query.unreadOnly) === 'true';

    const where: any = { userId };
    if (unreadOnly) {
      where.isRead = false;
    }

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    res.json({ notifications, unreadCount });
  } catch (error: any) {
    console.error('getNotifications Error:', error);
    res.status(500).json({ error: 'Failed to retrieve notifications.' });
  }
};

export const markNotificationRead = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user.id;
    const id = String(req.params.id);

    const existing = await prisma.notification.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }

    if (existing.userId !== userId) {
      res.status(403).json({ error: 'Forbidden: You cannot modify this notification.' });
      return;
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });

    const unreadCount = await prisma.notification.count({
      where: { userId, isRead: false },
    });

    res.json({ notification: updated, unreadCount });
  } catch (error: any) {
    console.error('markNotificationRead Error:', error);
    res.status(500).json({ error: 'Failed to mark notification as read.' });
  }
};

export const markAllNotificationsRead = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user.id;

    await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    res.json({ success: true, unreadCount: 0 });
  } catch (error: any) {
    console.error('markAllNotificationsRead Error:', error);
    res.status(500).json({ error: 'Failed to mark all notifications as read.' });
  }
};
