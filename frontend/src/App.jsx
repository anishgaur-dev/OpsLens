import { useEffect, useState } from "react";
import NotificationCenter from "./components/NotificationCenter";
import axios from "axios";

import {
  Activity,
  LayoutDashboard,
  Globe,
  Bell,
  Settings,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  XCircle,
  LoaderCircle,
  Zap,
  Trash2,
  Plus,
  BarChart3,
  X,
  AlertTriangle,
  Clock,
} from "lucide-react";

import { motion } from "framer-motion";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

import "./App.css";

const API_URL = "http://127.0.0.1:8000";
const AUTO_CHECK_INTERVAL = 60000;

function App() {
  const [backendStatus, setBackendStatus] =
    useState("checking");

  // MONITOR STATE
  const [monitors, setMonitors] = useState([]);
  const [loadingMonitors, setLoadingMonitors] =
    useState(true);
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [savingMonitor, setSavingMonitor] =
    useState(false);
  const [checkingId, setCheckingId] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // HISTORY STATE
  const [historyMonitor, setHistoryMonitor] =
    useState(null);
  const [historyData, setHistoryData] = useState([]);
  const [loadingHistory, setLoadingHistory] =
    useState(false);

  // NOTIFICATION HISTORY
  const [notifications, setNotifications] = useState(
    () => {
      try {
        const saved = localStorage.getItem(
          "opslens-notifications"
        );

        return saved ? JSON.parse(saved) : [];
      } catch {
        return [];
      }
    }
  );

  // BROWSER NOTIFICATION PERMISSION
  const [browserPermission, setBrowserPermission] =
    useState(() => {
      if (!("Notification" in window)) {
        return "unsupported";
      }

      return Notification.permission;
    });

  // SAVE NOTIFICATIONS IN BROWSER
  useEffect(() => {
    localStorage.setItem(
      "opslens-notifications",
      JSON.stringify(notifications.slice(0, 75))
    );
  }, [notifications]);

  // ADD A NEW NOTIFICATION
  const addNotification = (type, monitor) => {
    const isDown = type === "down";

    const notification = {
      id: Date.now().toString(),
      type,
      title: isDown
        ? "Website is down"
        : "Website recovered",
      message: isDown
        ? `${monitor.url} is not responding.`
        : `${monitor.url} is responding again.`,
      url: monitor.url,
      createdAt: new Date().toISOString(),
      read: false,
    };

    setNotifications((current) =>
      [notification, ...current].slice(0, 75)
    );

    // SHOW BROWSER NOTIFICATION
    if (
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      new Notification(notification.title, {
        body: notification.message,
      });
    }
  };

  // DETECT WEBSITE STATUS CHANGES
  const detectStatusChanges = (
    previousMonitors,
    updatedMonitors
  ) => {
    const previousById = new Map(
      previousMonitors.map((monitor) => [
        monitor.id,
        monitor,
      ])
    );

    updatedMonitors.forEach((monitor) => {
      const previous = previousById.get(monitor.id);

      if (!previous) return;

      if (
        previous.last_status !== "down" &&
        monitor.last_status === "down"
      ) {
        addNotification("down", monitor);
      } else if (
        previous.last_status === "down" &&
        monitor.last_status === "up"
      ) {
        addNotification("up", monitor);
      }
    });
  };

  // MARK ALL NOTIFICATIONS AS READ
  const handleMarkAllNotificationsRead = () => {
    setNotifications((current) =>
      current.map((item) => ({
        ...item,
        read: true,
      }))
    );
  };

  // CLEAR NOTIFICATION HISTORY
  const handleClearNotifications = () => {
    setNotifications([]);
  };

  // ENABLE BROWSER NOTIFICATIONS
  const handleEnableBrowserNotifications =
    async () => {
      if (!("Notification" in window)) {
        setBrowserPermission("unsupported");
        return;
      }

      const permission =
        await Notification.requestPermission();

      setBrowserPermission(permission);
    };

  // INCIDENT MANAGEMENT STATE
  const [incidents, setIncidents] = useState([]);

  const [incidentStats, setIncidentStats] =
    useState({
      total_incidents: 0,
      active_incidents: 0,
      resolved_incidents: 0,
    });

  const [incidentFilter, setIncidentFilter] =
    useState("all");

  const [loadingIncidents, setLoadingIncidents] =
    useState(true);

  const [refreshingIncidents, setRefreshingIncidents] =
    useState(false);

  // CHECK BACKEND CONNECTION
  const checkBackend = async () => {
    try {
      await axios.get(`${API_URL}/api/health`);
      setBackendStatus("connected");
    } catch {
      setBackendStatus("offline");
    }
  };

  // LOAD SAVED MONITORS
  const loadMonitors = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/api/monitors`
      );

      setMonitors(response.data);

      // Return latest monitor list
      return response.data;
    } catch {
      setError(
        "Could not load saved monitors. Check the backend."
      );

      return [];
    } finally {
      setLoadingMonitors(false);
    }
  };

  // LOAD INCIDENTS
  const loadIncidents = async () => {
    try {
      const [
        incidentsResponse,
        statsResponse,
      ] = await Promise.all([
        axios.get(`${API_URL}/api/incidents`),
        axios.get(`${API_URL}/api/incidents/stats`),
      ]);

      setIncidents(incidentsResponse.data);
      setIncidentStats(statsResponse.data);
    } catch (err) {
      console.error(
        "OpsLens: Could not load incidents",
        err
      );
    } finally {
      setLoadingIncidents(false);
      setRefreshingIncidents(false);
    }
  };

  // REFRESH INCIDENTS BUTTON
  const handleRefreshIncidents = async () => {
    setRefreshingIncidents(true);
    await loadIncidents();
  };

  // INITIAL LOAD
  useEffect(() => {
    checkBackend();
    loadMonitors();
    loadIncidents();

    const interval = setInterval(
      checkBackend,
      15000
    );

    return () => clearInterval(interval);
  }, []);

  // FORMAT WEBSITE URL
  const formatUrl = (value) => {
    let url = value.trim();

    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }

    return url;
  };

  // SAVE WEBSITE MONITOR
  const handleSaveMonitor = async (event) => {
    event.preventDefault();

    if (!websiteUrl.trim()) {
      setError("Please enter a website URL.");
      setMessage("");
      return;
    }

    setSavingMonitor(true);
    setError("");
    setMessage("");

    try {
      const response = await axios.post(
        `${API_URL}/api/monitors/save`,
        {
          url: formatUrl(websiteUrl),
        }
      );

      setMessage(response.data.message);
      setWebsiteUrl("");

      await loadMonitors();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Could not save this website."
      );
    } finally {
      setSavingMonitor(false);
    }
  };

  // CHECK A SAVED MONITOR
  const handleCheckMonitor = async (monitorId) => {
    setCheckingId(monitorId);
    setError("");
    setMessage("");

    try {
      const previousMonitors = monitors;

      await axios.post(
        `${API_URL}/api/monitors/${monitorId}/check`
      );

      const [updatedMonitors] = await Promise.all([
        loadMonitors(),
        loadIncidents(),
      ]);

      if (updatedMonitors) {
        detectStatusChanges(
          previousMonitors,
          updatedMonitors
        );
      }

      if (historyMonitor?.id === monitorId) {
        await loadHistory(
          monitorId,
          historyMonitor.url
        );
      }

      setMessage("Website check completed.");
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Could not check this website."
      );
    } finally {
      setCheckingId(null);
    }
  };

  // DELETE A MONITOR
  const handleDeleteMonitor = async (monitorId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this monitor and its history?"
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      await axios.delete(
        `${API_URL}/api/monitors/${monitorId}`
      );

      if (historyMonitor?.id === monitorId) {
        setHistoryMonitor(null);
        setHistoryData([]);
      }

      await Promise.all([
        loadMonitors(),
        loadIncidents(),
      ]);

      setMessage("Monitor deleted successfully.");
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Could not delete this monitor."
      );
    }
  };

  // LOAD RESPONSE-TIME HISTORY
  const loadHistory = async (
    monitorId,
    monitorUrl
  ) => {
    setHistoryMonitor({
      id: monitorId,
      url: monitorUrl,
    });

    setLoadingHistory(true);
    setHistoryData([]);

    try {
      const response = await axios.get(
        `${API_URL}/api/monitors/${monitorId}/history`
      );

      const chartData = response.data.map(
        (item, index) => ({
          ...item,
          checkNumber: index + 1,
          timeLabel: new Date(
            item.checked_at
          ).toLocaleTimeString(),
        })
      );

      setHistoryData(chartData);
    } catch {
      setError(
        "Could not load monitoring history."
      );
    } finally {
      setLoadingHistory(false);
    }
  };
    // AUTOMATIC WEBSITE MONITORING
  useEffect(() => {
    if (
      monitors.length === 0 ||
      backendStatus !== "connected"
    ) {
      return;
    }

    const automaticCheck = async () => {
      console.log(
        "OpsLens: Starting automatic website checks..."
      );

      for (const monitor of monitors) {
        try {
          await axios.post(
            `${API_URL}/api/monitors/${monitor.id}/check`
          );

          console.log(
            `OpsLens: Checked ${monitor.url}`
          );
        } catch (err) {
          console.error(
            `OpsLens: Automatic check failed for ${monitor.url}`,
            err
          );
        }
      }

      const previousMonitors = monitors;

      const [updatedMonitors] = await Promise.all([
        loadMonitors(),
        loadIncidents(),
      ]);

      if (updatedMonitors) {
        detectStatusChanges(
          previousMonitors,
          updatedMonitors
        );
      }

      // REFRESH HISTORY CHART
      if (historyMonitor) {
        try {
          const response = await axios.get(
            `${API_URL}/api/monitors/${historyMonitor.id}/history`
          );

          const chartData = response.data.map(
            (item, index) => ({
              ...item,
              checkNumber: index + 1,
              timeLabel: new Date(
                item.checked_at
              ).toLocaleTimeString(),
            })
          );

          setHistoryData(chartData);
        } catch (err) {
          console.error(
            "OpsLens: Could not refresh history chart",
            err
          );
        }
      }

      console.log(
        "OpsLens: Automatic checks completed."
      );
    };

    const interval = setInterval(
      automaticCheck,
      AUTO_CHECK_INTERVAL
    );

    return () => clearInterval(interval);
  }, [monitors, backendStatus, historyMonitor]);

  // DASHBOARD STATISTICS
  const successfulMonitors = monitors.filter(
    (monitor) => monitor.last_status === "up"
  ).length;

  const downMonitors = monitors.filter(
    (monitor) => monitor.last_status === "down"
  ).length;

  const responseTimes = monitors
    .map(
      (monitor) => monitor.last_response_time_ms
    )
    .filter((time) => time !== null);

  const averageResponseTime =
    responseTimes.length > 0
      ? Math.round(
          responseTimes.reduce(
            (total, time) => total + time,
            0
          ) / responseTimes.length
        )
      : null;

  const totalChecks = monitors.reduce(
    (total, monitor) =>
      total + (monitor.total_checks || 0),
    0
  );

  const totalSuccessfulChecks = monitors.reduce(
    (total, monitor) =>
      total + (monitor.successful_checks || 0),
    0
  );

  const totalFailedChecks = monitors.reduce(
    (total, monitor) =>
      total + (monitor.failed_checks || 0),
    0
  );

  const overallUptime =
    totalChecks > 0
      ? (
          (totalSuccessfulChecks / totalChecks) *
          100
        ).toFixed(2)
      : null;

  const totalDowntime = monitors.reduce(
    (total, monitor) =>
      total +
      (monitor.estimated_downtime_minutes || 0),
    0
  );

  // FILTER INCIDENTS
  const filteredIncidents = incidents.filter(
    (incident) => {
      if (incidentFilter === "active") {
        return incident.status === "active";
      }

      if (incidentFilter === "resolved") {
        return incident.status === "resolved";
      }

      return true;
    }
  );

  // FORMAT INCIDENT DURATION
  const formatDuration = (seconds) => {
    if (
      seconds === null ||
      seconds === undefined
    ) {
      return "--";
    }

    const totalSeconds = Math.max(
      0,
      Math.floor(seconds)
    );

    const days = Math.floor(
      totalSeconds / 86400
    );

    const hours = Math.floor(
      (totalSeconds % 86400) / 3600
    );

    const minutes = Math.floor(
      (totalSeconds % 3600) / 60
    );

    const remainingSeconds =
      totalSeconds % 60;

    if (days > 0) {
      return `${days}d ${hours}h`;
    }

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }

    if (minutes > 0) {
      return `${minutes}m ${remainingSeconds}s`;
    }

    return `${remainingSeconds}s`;
  };

  // GET INCIDENT DURATION
  const getIncidentDuration = (incident) => {
    if (incident.status === "resolved") {
      return formatDuration(
        incident.duration_seconds
      );
    }

    if (!incident.started_at) {
      return "--";
    }

    const startedAt = new Date(
      incident.started_at
    ).getTime();

    const currentTime = Date.now();

    const durationSeconds = Math.floor(
      (currentTime - startedAt) / 1000
    );

    return formatDuration(durationSeconds);
  };

  // BACKEND STATUS TEXT
  const statusText = {
    checking: "Checking connection",
    connected: "Backend connected",
    offline: "Backend offline",
  };

  return (
    <div className="app-shell">
      {/* SIDEBAR */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Activity size={23} />
          </div>

          <div className="brand-text">
            <h2>OpsLens</h2>
            <span>MONITORING PLATFORM</span>
          </div>
        </div>

        <div className="sidebar-section">
          <p className="sidebar-label">WORKSPACE</p>

          <a
            href="#dashboard"
            className="nav-item active"
          >
            <LayoutDashboard size={19} />
            <span>Dashboard</span>
          </a>

          <a href="#monitors" className="nav-item">
            <Globe size={19} />
            <span>Website Monitor</span>
          </a>

          <a href="#incidents" className="nav-item">
            <Bell size={19} />
            <span>Incidents</span>
          </a>
        </div>

        <div className="sidebar-bottom">
          <a href="#settings" className="nav-item">
            <Settings size={19} />
            <span>Settings</span>
          </a>

          <div className="sidebar-profile">
            <div className="profile-avatar">O</div>

            <div>
              <strong>OpsLens User</strong>
              <span>Administrator</span>
            </div>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main-content" id="dashboard">
        <header className="topbar">
          <div>
            <p className="breadcrumb">
              Workspace / Dashboard
            </p>

            <h1>Dashboard</h1>
          </div>

          <div className="topbar-actions">
            <NotificationCenter
              notifications={notifications}
              onMarkAllRead={
                handleMarkAllNotificationsRead
              }
              onClearAll={handleClearNotifications}
              onEnableBrowserNotifications={
                handleEnableBrowserNotifications
              }
              browserPermission={browserPermission}
            />

            <div
              className={`system-status ${backendStatus}`}
            >
              <span className="status-dot"></span>
              {statusText[backendStatus]}
            </div>
          </div>
        </header>

        {/* WELCOME SECTION */}
        <section className="welcome-section">
          <div>
            <div className="welcome-badge">
              <ShieldCheck size={15} />
              Monitoring workspace
            </div>

            <h2>
              Welcome to <span>OpsLens</span>
            </h2>

            <p>
              Monitor website availability and performance
              from one place.
            </p>
          </div>

          <div className="welcome-icon">
            <Activity size={42} />
          </div>
        </section>

        {/* DASHBOARD STATISTICS */}
        <section className="stats-grid">
          <motion.div
            className="stat-card"
            whileHover={{ y: -4 }}
          >
            <div className="stat-card-top">
              <span>Total Monitors</span>

              <div className="stat-icon purple">
                <Globe size={20} />
              </div>
            </div>

            <h3>{monitors.length}</h3>

            <p className="stat-description">
              Saved websites
            </p>
          </motion.div>

          <motion.div
            className="stat-card"
            whileHover={{ y: -4 }}
          >
            <div className="stat-card-top">
              <span>Websites Up</span>

              <div className="stat-icon green">
                <CheckCircle2 size={20} />
              </div>
            </div>

            <h3>{successfulMonitors}</h3>

            <p className="stat-description">
              Last checked status
            </p>
          </motion.div>

          <motion.div
            className="stat-card"
            whileHover={{ y: -4 }}
          >
            <div className="stat-card-top">
              <span>Avg. Response</span>

              <div className="stat-icon blue">
                <Zap size={20} />
              </div>
            </div>

            <h3>
              {averageResponseTime ?? "--"}
              <small> ms</small>
            </h3>

            <p className="stat-description">
              Across checked websites
            </p>
          </motion.div>

          <motion.div
            className="stat-card"
            whileHover={{ y: -4 }}
          >
            <div className="stat-card-top">
              <span>Websites Down</span>

              <div className="stat-icon orange">
                <Bell size={20} />
              </div>
            </div>

            <h3>{downMonitors}</h3>

            <p className="stat-description">
              Last checked status
            </p>
          </motion.div>

          <motion.div
            className="stat-card"
            whileHover={{ y: -4 }}
          >
            <div className="stat-card-top">
              <span>Overall Uptime</span>

              <div className="stat-icon green">
                <Activity size={20} />
              </div>
            </div>

            <h3>
              {overallUptime !== null
                ? `${overallUptime}%`
                : "--"}
            </h3>

            <p className="stat-description">
              Based on {totalChecks} recorded checks
            </p>
          </motion.div>

          {/* INCIDENT STATISTICS CARD */}
          <motion.div
            className="stat-card"
            whileHover={{ y: -4 }}
          >
            <div className="stat-card-top">
              <span>Active Incidents</span>

              <div className="stat-icon orange">
                <AlertTriangle size={20} />
              </div>
            </div>

            <h3>
              {incidentStats.active_incidents}
            </h3>

            <p className="stat-description">
              Currently unresolved
            </p>
          </motion.div>
        </section>
                {/* ADD WEBSITE MONITOR */}
        <section
          className="dashboard-panel monitor-panel"
          id="monitors"
        >
          <div className="panel-header">
            <div>
              <h3>Add Website Monitor</h3>

              <p>
                Save a public website to your monitoring list.
              </p>
            </div>

            <div className="panel-icon">
              <Globe size={20} />
            </div>
          </div>

          <form
            className="monitor-form"
            onSubmit={handleSaveMonitor}
          >
            <label htmlFor="website-url">
              Website URL
            </label>

            <div className="monitor-input-row">
              <input
                id="website-url"
                type="text"
                placeholder="https://example.com"
                value={websiteUrl}
                onChange={(event) =>
                  setWebsiteUrl(event.target.value)
                }
                disabled={savingMonitor}
              />

              <button
                type="submit"
                className="monitor-button"
                disabled={savingMonitor}
              >
                {savingMonitor ? (
                  <>
                    <LoaderCircle
                      size={17}
                      className="spin"
                    />
                    Saving...
                  </>
                ) : (
                  <>
                    <Plus size={17} />
                    Save Monitor
                  </>
                )}
              </button>
            </div>

            <p className="monitor-help">
              Example: google.com or https://example.com
            </p>
          </form>

          {message && (
            <div className="notice success-notice">
              <CheckCircle2 size={18} />
              {message}
            </div>
          )}

          {error && (
            <div className="notice error-notice">
              <XCircle size={18} />
              {error}
            </div>
          )}
        </section>

        {/* SAVED MONITORS */}
        <section
          className="dashboard-panel"
          id="saved-monitors"
        >
          <div className="panel-header">
            <div>
              <h3>Saved Monitors</h3>

              <p>
                Websites saved in your OpsLens workspace.
              </p>
            </div>

            <span className="panel-count">
              {monitors.length}{" "}
              {monitors.length === 1
                ? "monitor"
                : "monitors"}
            </span>
          </div>

          {loadingMonitors ? (
            <div className="empty-state">
              <LoaderCircle
                size={25}
                className="spin"
              />

              <h4>Loading monitors...</h4>
            </div>
          ) : monitors.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <Globe size={27} />
              </div>

              <h4>No saved monitors yet</h4>

              <p>
                Enter a website above and click Save Monitor
                to add your first website.
              </p>
            </div>
          ) : (
            <div className="saved-monitor-list">
              {monitors.map((monitor) => (
                <motion.div
                  className="saved-monitor-item"
                  key={monitor.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <div className="monitor-list-icon">
                    <Globe size={20} />
                  </div>

                  <div className="monitor-list-info">
                    <strong>{monitor.url}</strong>

                    <span>
                      {monitor.last_checked
                        ? `Last checked: ${new Date(
                            monitor.last_checked
                          ).toLocaleString()}`
                        : "Not checked yet"}
                    </span>

                    {monitor.last_response_time_ms !==
                      null && (
                      <span>
                        Response time:{" "}
                        {monitor.last_response_time_ms} ms
                      </span>
                    )}

                    <span className="monitor-uptime-details">
                      Uptime:{" "}
                      {monitor.total_checks > 0
                        ? `${monitor.uptime_percentage}%`
                        : "--"}
                      {" · "}
                      Checks: {monitor.total_checks || 0}
                      {" · "}
                      Failed: {monitor.failed_checks || 0}
                    </span>

                    <span className="monitor-uptime-details">
                      Estimated downtime:{" "}
                      {monitor.total_checks > 0
                        ? `${monitor.estimated_downtime_minutes} min`
                        : "--"}
                    </span>
                  </div>

                  <span
                    className={`monitor-badge ${
                      monitor.last_status === "up"
                        ? "up"
                        : monitor.last_status === "down"
                        ? "down"
                        : "unknown"
                    }`}
                  >
                    {monitor.last_status.toUpperCase()}
                  </span>

                  <div className="monitor-actions">
                    <button
                      className="monitor-action-button"
                      onClick={() =>
                        handleCheckMonitor(monitor.id)
                      }
                      disabled={
                        checkingId === monitor.id
                      }
                      title="Check website"
                    >
                      {checkingId === monitor.id ? (
                        <LoaderCircle
                          size={17}
                          className="spin"
                        />
                      ) : (
                        <RefreshCw size={17} />
                      )}
                    </button>

                    <button
                      className="monitor-action-button"
                      onClick={() =>
                        loadHistory(
                          monitor.id,
                          monitor.url
                        )
                      }
                      title="View response-time history"
                    >
                      <BarChart3 size={17} />
                    </button>

                    <button
                      className="monitor-action-button delete-button"
                      onClick={() =>
                        handleDeleteMonitor(monitor.id)
                      }
                      title="Delete monitor"
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* INCIDENT MANAGEMENT */}
        <section
          className="dashboard-panel"
          id="incidents"
        >
          <div className="panel-header">
            <div>
              <h3>Incident Management</h3>

              <p>
                Track website outages and recovery events.
              </p>
            </div>

            <button
              className="monitor-action-button"
              onClick={handleRefreshIncidents}
              disabled={refreshingIncidents}
              title="Refresh incidents"
            >
              {refreshingIncidents ? (
                <LoaderCircle
                  size={17}
                  className="spin"
                />
              ) : (
                <RefreshCw size={17} />
              )}
            </button>
          </div>

          {/* INCIDENT SUMMARY */}
          <div className="history-summary">
            <div>
              <span>Total Incidents</span>

              <strong>
                {incidentStats.total_incidents}
              </strong>
            </div>

            <div>
              <span>Active</span>

              <strong>
                {incidentStats.active_incidents}
              </strong>
            </div>

            <div>
              <span>Resolved</span>

              <strong>
                {incidentStats.resolved_incidents}
              </strong>
            </div>
          </div>

          {/* INCIDENT FILTER */}
          <div className="monitor-input-row">
            <select
              value={incidentFilter}
              onChange={(event) =>
                setIncidentFilter(event.target.value)
              }
              aria-label="Filter incidents"
            >
              <option value="all">
                All Incidents
              </option>

              <option value="active">
                Active Incidents
              </option>

              <option value="resolved">
                Resolved Incidents
              </option>
            </select>
          </div>

          {/* INCIDENT LIST */}
          {loadingIncidents ? (
            <div className="empty-state">
              <LoaderCircle
                size={25}
                className="spin"
              />

              <h4>Loading incidents...</h4>
            </div>
          ) : filteredIncidents.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <ShieldCheck size={27} />
              </div>

              <h4>
                {incidentFilter === "active"
                  ? "No active incidents"
                  : incidentFilter === "resolved"
                  ? "No resolved incidents"
                  : "No incidents recorded"}
              </h4>

              <p>
                When a monitored website goes down,
                its incident will appear here.
              </p>
            </div>
          ) : (
            <div className="saved-monitor-list">
              {filteredIncidents.map((incident) => (
                <motion.div
                  className="saved-monitor-item"
                  key={incident.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <div className="monitor-list-icon">
                    {incident.status === "active" ? (
                      <AlertTriangle size={20} />
                    ) : (
                      <CheckCircle2 size={20} />
                    )}
                  </div>

                  <div className="monitor-list-info">
                    <strong>
                      {incident.monitor_url ||
                        incident.url ||
                        "Website incident"}
                    </strong>

                    <span>
                      {incident.title ||
                        "Website outage detected"}
                    </span>

                    <span>
                      Started:{" "}
                      {incident.started_at
                        ? new Date(
                            incident.started_at
                          ).toLocaleString()
                        : "--"}
                    </span>

                    {incident.status === "resolved" &&
                      incident.resolved_at && (
                        <span>
                          Resolved:{" "}
                          {new Date(
                            incident.resolved_at
                          ).toLocaleString()}
                        </span>
                      )}

                    <span className="monitor-uptime-details">
                      <Clock
                        size={13}
                        style={{
                          display: "inline",
                          marginRight: 5,
                        }}
                      />

                      Duration:{" "}
                      {getIncidentDuration(incident)}
                    </span>
                  </div>

                  <span
                    className={`monitor-badge ${
                      incident.status === "active"
                        ? "down"
                        : "up"
                    }`}
                  >
                    {incident.status === "active"
                      ? "ACTIVE"
                      : "RESOLVED"}
                  </span>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* RESPONSE-TIME HISTORY */}
        {historyMonitor && (
          <section className="dashboard-panel history-panel">
            <div className="panel-header">
              <div>
                <h3>Response-Time History</h3>
                <p>{historyMonitor.url}</p>
              </div>

              <button
                className="monitor-action-button"
                onClick={() => {
                  setHistoryMonitor(null);
                  setHistoryData([]);
                }}
                title="Close history"
              >
                <X size={18} />
              </button>
            </div>

            {loadingHistory ? (
              <div className="empty-state">
                <LoaderCircle
                  size={25}
                  className="spin"
                />

                <h4>Loading history...</h4>
              </div>
            ) : historyData.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">
                  <BarChart3 size={27} />
                </div>

                <h4>No history available yet</h4>

                <p>
                  Click the check button beside this website
                  at least once to record a response-time
                  result. Check it several times to build
                  a trend.
                </p>
              </div>
            ) : (
              <>
                <div className="history-summary">
                  <div>
                    <span>Recorded checks</span>
                    <strong>{historyData.length}</strong>
                  </div>

                  <div>
                    <span>Latest response</span>

                    <strong>
                      {
                        historyData[
                          historyData.length - 1
                        ].response_time_ms
                      }{" "}
                      ms
                    </strong>
                  </div>
                </div>

                <div className="history-chart">
                  <ResponsiveContainer
                    width="100%"
                    height={300}
                  >
                    <LineChart
                      data={historyData}
                      margin={{
                        top: 15,
                        right: 20,
                        left: 5,
                        bottom: 5,
                      }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(255,255,255,0.08)"
                      />

                      <XAxis
                        dataKey="checkNumber"
                        stroke="#9290a5"
                        tick={{ fontSize: 12 }}
                        label={{
                          value: "Check number",
                          position: "insideBottom",
                          offset: -2,
                          fill: "#9290a5",
                          fontSize: 12,
                        }}
                      />

                      <YAxis
                        stroke="#9290a5"
                        tick={{ fontSize: 12 }}
                        label={{
                          value: "Response (ms)",
                          angle: -90,
                          position: "insideLeft",
                          fill: "#9290a5",
                          fontSize: 12,
                        }}
                      />

                      <Tooltip
                        contentStyle={{
                          background: "#171727",
                          border:
                            "1px solid rgba(255,255,255,0.1)",
                          borderRadius: 10,
                          color: "#f5f3ff",
                        }}
                        labelFormatter={(value) =>
                          `Check ${value}`
                        }
                        formatter={(value) => [
                          `${value} ms`,
                          "Response time",
                        ]}
                      />

                      <Line
                        type="monotone"
                        dataKey="response_time_ms"
                        stroke="#a78bfa"
                        strokeWidth={3}
                        dot={{
                          r: 4,
                          fill: "#a78bfa",
                          strokeWidth: 0,
                        }}
                        activeDot={{ r: 6 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <p className="monitor-help">
                  Each point represents one saved website
                  check. Automatic checks run every 60
                  seconds while the dashboard is open.
                </p>
              </>
            )}
          </section>
        )}

        {/* FOOTER */}
        <footer className="dashboard-footer">
          <span>OpsLens Monitoring Platform</span>

          <span>
            <span
              className={`footer-status ${
                backendStatus === "connected"
                  ? "online"
                  : ""
              }`}
            ></span>

            API{" "}
            {backendStatus === "connected"
              ? "Connected"
              : backendStatus === "offline"
              ? "Disconnected"
              : "Checking"}
          </span>
        </footer>
      </main>
    </div>
  );
}

export default App;