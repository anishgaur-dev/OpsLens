import { useEffect, useState } from "react";
import {
  Bell,
  CheckCheck,
  Trash2,
  X,
  BellRing,
  Clock,
} from "lucide-react";

import { AnimatePresence, motion } from "framer-motion";

import "./NotificationCenter.css";

function NotificationCenter({
  notifications = [],
  onMarkAllRead,
  onClearAll,
  onEnableBrowserNotifications,
  browserPermission = "default",
}) {
  const [isOpen, setIsOpen] = useState(false);

  const unreadCount = notifications.filter(
    (notification) => !notification.read
  ).length;

  // CLOSE PANEL WHEN ESCAPE IS PRESSED
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, []);

  // FORMAT NOTIFICATION TIME
  const formatTime = (dateValue) => {
    if (!dateValue) {
      return "Unknown time";
    }

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return "Unknown time";
    }

    return date.toLocaleString();
  };

  // GET NOTIFICATION ICON
  const getNotificationIcon = (type) => {
    if (type === "down") {
      return (
        <span className="notification-type-icon down">
          <BellRing size={18} />
        </span>
      );
    }

    return (
      <span className="notification-type-icon up">
        <CheckCheck size={18} />
      </span>
    );
  };

  return (
    <div className="notification-center">
      {/* NOTIFICATION BELL */}
      <button
        type="button"
        className={`notification-bell ${
          isOpen ? "active" : ""
        }`}
        onClick={() => setIsOpen((current) => !current)}
        aria-label="Open notifications"
        aria-expanded={isOpen}
      >
        <Bell size={21} />

        {unreadCount > 0 && (
          <span className="notification-count">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* NOTIFICATION PANEL */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* OUTSIDE CLICK OVERLAY */}
            <motion.div
              className="notification-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
            />

            <motion.div
              className="notification-panel"
              initial={{
                opacity: 0,
                y: -10,
                scale: 0.97,
              }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
              }}
              exit={{
                opacity: 0,
                y: -10,
                scale: 0.97,
              }}
              transition={{
                duration: 0.18,
              }}
            >
              {/* PANEL HEADER */}
              <div className="notification-header">
                <div>
                  <h3>Notifications</h3>

                  <p>
                    {unreadCount > 0
                      ? `${unreadCount} unread notification${
                          unreadCount === 1 ? "" : "s"
                        }`
                      : "You're all caught up"}
                  </p>
                </div>

                <button
                  type="button"
                  className="notification-close"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close notifications"
                >
                  <X size={18} />
                </button>
              </div>

              {/* NOTIFICATION ACTIONS */}
              <div className="notification-toolbar">
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  disabled={unreadCount === 0}
                >
                  <CheckCheck size={15} />
                  Mark all read
                </button>

                <button
                  type="button"
                  onClick={onClearAll}
                  disabled={notifications.length === 0}
                >
                  <Trash2 size={15} />
                  Clear all
                </button>
              </div>

              {/* BROWSER NOTIFICATION PERMISSION */}
              {browserPermission !== "granted" &&
                browserPermission !== "unsupported" && (
                  <div className="browser-notification-option">
                    <div>
                      <BellRing size={17} />

                      <span>
                        Enable desktop notifications
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={
                        onEnableBrowserNotifications
                      }
                    >
                      Enable
                    </button>
                  </div>
                )}

              {browserPermission === "unsupported" && (
                <div className="browser-notification-message">
                  Browser notifications are not supported
                  in this browser.
                </div>
              )}

              {browserPermission === "denied" && (
                <div className="browser-notification-message">
                  Notifications are blocked in browser
                  settings.
                </div>
              )}

              {/* NOTIFICATION LIST */}
              <div className="notification-list">
                {notifications.length === 0 ? (
                  <div className="notification-empty">
                    <div className="notification-empty-icon">
                      <Bell size={25} />
                    </div>

                    <h4>No notifications</h4>

                    <p>
                      Website status changes will appear
                      here.
                    </p>
                  </div>
                ) : (
                  notifications.map((notification) => (
                    <div
                      className={`notification-item ${
                        notification.read
                          ? "read"
                          : "unread"
                      }`}
                      key={notification.id}
                    >
                      {getNotificationIcon(
                        notification.type
                      )}

                      <div className="notification-content">
                        <strong>
                          {notification.title}
                        </strong>

                        <p>
                          {notification.message}
                        </p>

                        <span className="notification-time">
                          <Clock size={12} />

                          {formatTime(
                            notification.createdAt
                          )}
                        </span>
                      </div>

                      {!notification.read && (
                        <span className="notification-unread-dot" />
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* PANEL FOOTER */}
              <div className="notification-footer">
                <span>
                  OpsLens Notification Center
                </span>

                <span>
                  {notifications.length} total
                </span>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

export default NotificationCenter;