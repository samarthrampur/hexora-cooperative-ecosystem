import { PrismaClient } from '@prisma/client';

interface NotificationPayload {
  userId: string;
  title: string;
  message: string;
  type?: string;
  link?: string;
}

export const createUserNotification = async (
  prismaClient: PrismaClient,
  payload: NotificationPayload
): Promise<void> => {
  try {
    await prismaClient.notification.create({
      data: {
        userId: payload.userId,
        title: payload.title,
        message: payload.message,
        type: payload.type || 'SYSTEM',
        link: payload.link || null,
      },
    });
  } catch (err) {
    console.warn('Non-blocking notification write failed:', err);
  }
};
