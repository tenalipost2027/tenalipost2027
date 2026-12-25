import { adminNotices } from '../shared/AdminControls';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { DataSync } from '../core/utils/dataSync';
import { Announcement } from '../models';
import { AnnouncementService } from '../services/announcementService';
import { PushService } from '../services/pushService';

interface NotificationContextValue {
  announcements: Announcement[];
  isLoading: boolean;
  errorMessage: string | null;
  unreadCount: number;
  loadAnnouncements: (userId?: string | null, isAdmin?: boolean) => Promise<void>;
  dismissNotifications: (ids: string[]) => Promise<void>;
  markAsRead: (announcementId: string, userId?: string | null) => Promise<void>;
  markAllAsRead: (userId?: string | null) => Promise<void>;
  createAnnouncement: (params: {
    title: string;
    message: string;
    isPublished?: boolean;
    createdBy?: string;
  }) => Promise<boolean>;
  updateAnnouncement: (params: {
    id: string;
    title?: string;
    message?: string;
    isPublished?: boolean;
  }) => Promise<boolean>;
  deleteAnnouncement: (id: string) => Promise<boolean>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, isAdmin: authenticatedAdmin } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const requestVersion = useRef(0);
  const currentOwner = useRef(user?.id);
  currentOwner.current = user?.id;

  const unreadCount = announcements.filter((a) => !a.isRead && a.isPublished).length;

  const loadAnnouncements = async (userId?: string | null, isAdmin = authenticatedAdmin) => {
    const version = ++requestVersion.current;
    const owner = user?.id;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const list = await AnnouncementService.fetchAnnouncements(userId ?? user?.id, isAdmin);
      if (version === requestVersion.current && currentOwner.current === owner) setAnnouncements(list);
    } catch (e: any) {
      if (version === requestVersion.current && currentOwner.current === owner) setErrorMessage(e?.message ?? String(e));
    } finally {
      if (version === requestVersion.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    setAnnouncements([]);
    if (!user?.id) return;
    void PushService.register().catch(() => {});
    void loadAnnouncements(user.id, authenticatedAdmin);
    return DataSync.subscribe(topic => {
      if (topic === 'all' || topic === 'announcements') void loadAnnouncements(user.id, authenticatedAdmin);
    });
  }, [user?.id, authenticatedAdmin]);

  const dismissNotifications = async (ids: string[]) => {
    if (!user?.id) throw new Error('Sign in to remove notifications.');
    await AnnouncementService.dismissForUser(ids, user.id);
    setAnnouncements(prev => prev.filter(item => !ids.includes(item.id)));
  };

  const markAsRead = async (announcementId: string, userId?: string | null) => {
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === announcementId ? { ...a, isRead: true } : a))
    );
    if (userId) {
      await AnnouncementService.markAsRead(announcementId, userId);
    }
  };

  const markAllAsRead = async (userId?: string | null) => {
    const ids = announcements.map((a) => a.id);
    setAnnouncements((prev) => prev.map((a) => ({ ...a, isRead: true })));
    if (userId) {
      await AnnouncementService.markAllAsRead(ids, userId);
    }
  };

  const createAnnouncement = async (params: {
    title: string;
    message: string;
    isPublished?: boolean;
    createdBy?: string;
  }) => {
    try {
      const created = await AnnouncementService.createAnnouncement(params);
      setAnnouncements((prev) => [created, ...prev.filter(item => item.id !== created.id)]);
      return true;
    } catch (e: any) {
      setErrorMessage(e?.message ?? String(e));
      adminNotices.show(e?.message ?? 'This change was not saved.', 'error');
      return false;
    }
  };

  const updateAnnouncement = async (params: {
    id: string;
    title?: string;
    message?: string;
    isPublished?: boolean;
  }) => {
    try {
      await AnnouncementService.updateAnnouncement(params);
      setAnnouncements((prev) =>
        prev.map((a) =>
          a.id === params.id
            ? {
                ...a,
                ...(params.title !== undefined ? { title: params.title } : {}),
                ...(params.message !== undefined ? { message: params.message } : {}),
                ...(params.isPublished !== undefined
                  ? { isPublished: params.isPublished }
                  : {}),
              }
            : a
        )
      );
      return true;
    } catch (e: any) {
      setErrorMessage(e?.message ?? String(e));
      return false;
    }
  };

  const deleteAnnouncement = async (id: string) => {
    try {
      await AnnouncementService.deleteAnnouncement(id);
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      return true;
    } catch (e: any) {
      setErrorMessage(e?.message ?? String(e));
      return false;
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        announcements,
        isLoading,
        errorMessage,
        unreadCount,
        loadAnnouncements,
        dismissNotifications,
        markAsRead,
        markAllAsRead,
        createAnnouncement,
        updateAnnouncement,
        deleteAnnouncement,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
};
