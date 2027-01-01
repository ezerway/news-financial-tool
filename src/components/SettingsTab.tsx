'use client';

import React, { useState, useEffect } from 'react';
import {
  Save,
  Key,
  Check,
  Sparkles,
  Sliders,
  ExternalLink,
  Smartphone,
  Download,
  Lock,
  HardDrive,
  Layers,
  Terminal,
  Trash2,
  RefreshCw,
  Loader2,
  Image as ImageIcon,
  Video,
  Bell,
  Send,
  Eye,
  EyeOff,
  AlertCircle,
  Film,
  Link2,
  FileText,
  TrendingUp,
  Cpu,
  Palette,
  Activity,
  Settings as SettingsIcon,
  Copy,
  Webhook,
  Volume2,
} from 'lucide-react';
import FacebookIcon from './FacebookIcon';
import TikTokIcon from './TikTokIcon';
import YouTubeIcon from './YouTubeIcon';
import ZaloIcon from './ZaloIcon';
import BackupRestoreSection from './BackupRestoreSection';
import AdminSecuritySection from './AdminSecuritySection';
import TemplatesTab from './TemplatesTab';
import LogsTab from './LogsTab';
import { useI18n } from '@/context/I18nThemeContext';
import { POST_IMAGE_THEMES } from '@/lib/post-image-themes';
import {
  isBrowserNotificationSupported,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from '@/lib/browser-notifications';

interface SettingsTabProps {
  settings: Record<string, string>;
  fbStatus: {
    loggedIn: boolean;
    username?: string;
    message: string;
    targetType?: string;
    pageUrl?: string;
    pageName?: string;
  };
  onSaveSettings: (newSettings: Record<string, string>) => Promise<void>;
  onConnectFb: (url?: string) => void;
  onRefreshData?: () => Promise<void>;
  logs?: any[];
  onClearLogs?: () => Promise<void>;
  logsLimit?: string;
  onLogsLimitChange?: (limit: string) => void;
  onRefreshLogs?: () => Promise<void>;
  isLoadingLogs?: boolean;
  onNotify?: (message: string, type: 'info' | 'success' | 'warning' | 'error') => void;
  initialSubTab?: 'general' | 'templates' | 'logs';
}

export default function SettingsTab({
  settings,
  fbStatus,
  onSaveSettings,
  onConnectFb,
  onRefreshData,
  logs,
  onClearLogs,
  logsLimit,
  onLogsLimitChange,
  onRefreshLogs,
  isLoadingLogs,
  onNotify,
  initialSubTab = 'general',
}: SettingsTabProps) {
  const { t, lang } = useI18n();
  const [subTab, setSubTab] = useState<'general' | 'templates' | 'logs'>(initialSubTab);
  const [activeSection, setActiveSection] = useState<'all' | 'social' | 'notifications' | 'ai' | 'webhook' | 'storage' | 'security' | 'backup' | 'pwa'>('all');
  const [form, setForm] = useState<Record<string, string>>({
    gemini_api_key: settings.gemini_api_key || '',
    fb_target_type: settings.fb_target_type || 'page',
    fb_page_url: settings.fb_page_url || (settings.fb_target_url && !settings.fb_target_url.endsWith('facebook.com/') ? settings.fb_target_url : ''),
    fb_page_name: settings.fb_page_name || '',
    fb_target_url: settings.fb_target_url || 'https://www.facebook.com/',
    fb_asset_id: settings.fb_asset_id || '',
    target_geo: settings.target_geo || 'VN',
    crawler_category: settings.crawler_category || '3',
    multi_geo_native_lang: settings.multi_geo_native_lang || 'true',
    active_geos: settings.active_geos || '["VN","US","SG","GB","JP"]',
    post_tone: settings.post_tone || 'finance_news',
    auto_mode: settings.auto_mode || 'false',
    developer_mode: settings.developer_mode || 'false',
    fb_reel_auto_post: settings.fb_reel_auto_post || 'true',
    tiktok_auto_post: settings.tiktok_auto_post || 'true',
    youtube_auto_post: settings.youtube_auto_post || 'true',
    youtube_channel_url: settings.youtube_channel_url || '',
    zalo_auto_post: settings.zalo_auto_post || 'true',
    reel_use_original_audio_default: settings.reel_use_original_audio_default || 'false',
    browser_notify_enabled: settings.browser_notify_enabled || 'true',
    telegram_notify_enabled: settings.telegram_notify_enabled || 'false',
    telegram_bot_token: settings.telegram_bot_token || '',
    telegram_chat_id: settings.telegram_chat_id || '',
    slack_notify_enabled: settings.slack_notify_enabled || 'false',
    slack_webhook_url: settings.slack_webhook_url || '',
    notify_on_success: settings.notify_on_success || 'true',
    notify_on_failure: settings.notify_on_failure || 'true',
    filter_keywords:
      settings.filter_keywords ||
      'tài chính, chứng khoán, ngân hàng, bất động sản, kinh tế, crypto, usd, vàng, lạm phát',
    crawler_interval_minutes: settings.crawler_interval_minutes || '60',
    crawler_enabled: settings.crawler_enabled || 'true',
    posts_per_cycle: settings.posts_per_cycle || '1',
    redirect_proxy_enabled: settings.redirect_proxy_enabled || 'true',
    video_default_template: settings.video_default_template || 'random',
    auto_video_publish_after_post: settings.auto_video_publish_after_post || 'false',
    ollama_enabled: settings.ollama_enabled || 'false',
    ollama_endpoint: settings.ollama_endpoint || 'http://127.0.0.1:11434',
    ollama_model: settings.ollama_model || 'qwen2.5:3b',
    ollama_role: settings.ollama_role || 'extract_only',
    ollama_timeout_seconds: settings.ollama_timeout_seconds || '180',
    ollama_extract_enabled: settings.ollama_extract_enabled || 'true',
    ollama_post_mode: settings.ollama_post_mode || (settings.ollama_role === 'extract_and_fallback' ? 'fallback' : 'fallback'),
    ollama_post_model: settings.ollama_post_model || '',
    ollama_video_mode: settings.ollama_video_mode || 'fallback',
    ollama_video_model: settings.ollama_video_model || '',
    daily_commodity_enabled: settings.daily_commodity_enabled || 'true',
    daily_commodity_window_start: settings.daily_commodity_window_start || '8',
    daily_commodity_window_end: settings.daily_commodity_window_end || '9',
    daily_commodity_timezone: settings.daily_commodity_timezone || 'Asia/Ho_Chi_Minh',
    daily_commodity_items: settings.daily_commodity_items || '["gold","oil"]',
    daily_commodity_widget_duration: settings.daily_commodity_widget_duration || '21',
    fb_post_auto_image: settings.fb_post_auto_image || 'true',
    fb_post_image_aspect: settings.fb_post_image_aspect || '4:5',
    fb_post_image_theme: settings.fb_post_image_theme || 'random',
    webhook_enabled: settings.webhook_enabled || 'false',
    webhook_secret: settings.webhook_secret || '',
    webhook_default_action: settings.webhook_default_action || 'draft',
    brand_name: settings.brand_name || 'Financial News',
    brand_short: settings.brand_short || 'FN',
    brand_domain: settings.brand_domain || 'financial-news.ezerway.com',
  });

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      gemini_api_key: settings.gemini_api_key ?? prev.gemini_api_key,
      fb_target_type: settings.fb_target_type ?? prev.fb_target_type,
      fb_page_url: settings.fb_page_url ?? prev.fb_page_url,
      fb_page_name: settings.fb_page_name ?? prev.fb_page_name,
      fb_target_url: settings.fb_target_url ?? prev.fb_target_url,
      fb_asset_id: settings.fb_asset_id ?? prev.fb_asset_id,
      target_geo: settings.target_geo ?? prev.target_geo,
      multi_geo_native_lang: settings.multi_geo_native_lang ?? prev.multi_geo_native_lang,
      active_geos: settings.active_geos ?? prev.active_geos,
      post_tone: settings.post_tone ?? prev.post_tone,
      auto_mode: settings.auto_mode ?? prev.auto_mode,
      developer_mode: settings.developer_mode ?? prev.developer_mode,
      fb_reel_auto_post: settings.fb_reel_auto_post ?? prev.fb_reel_auto_post,
      tiktok_auto_post: settings.tiktok_auto_post ?? prev.tiktok_auto_post,
      youtube_auto_post: settings.youtube_auto_post ?? prev.youtube_auto_post,
      youtube_channel_url: settings.youtube_channel_url ?? prev.youtube_channel_url,
      zalo_auto_post: settings.zalo_auto_post ?? prev.zalo_auto_post,
      reel_use_original_audio_default: settings.reel_use_original_audio_default ?? prev.reel_use_original_audio_default,
      browser_notify_enabled: settings.browser_notify_enabled ?? prev.browser_notify_enabled,
      telegram_notify_enabled: settings.telegram_notify_enabled ?? prev.telegram_notify_enabled,
      telegram_bot_token: settings.telegram_bot_token ?? prev.telegram_bot_token,
      telegram_chat_id: settings.telegram_chat_id ?? prev.telegram_chat_id,
      slack_notify_enabled: settings.slack_notify_enabled ?? prev.slack_notify_enabled,
      slack_webhook_url: settings.slack_webhook_url ?? prev.slack_webhook_url,
      notify_on_success: settings.notify_on_success ?? prev.notify_on_success,
      notify_on_failure: settings.notify_on_failure ?? prev.notify_on_failure,
      filter_keywords: settings.filter_keywords ?? prev.filter_keywords,
      crawler_interval_minutes: settings.crawler_interval_minutes ?? prev.crawler_interval_minutes,
      crawler_enabled: settings.crawler_enabled ?? prev.crawler_enabled,
      posts_per_cycle: settings.posts_per_cycle ?? prev.posts_per_cycle,
      redirect_proxy_enabled: settings.redirect_proxy_enabled ?? prev.redirect_proxy_enabled,
      video_default_template: settings.video_default_template ?? prev.video_default_template,
      auto_video_publish_after_post: settings.auto_video_publish_after_post ?? prev.auto_video_publish_after_post,
      ollama_enabled: settings.ollama_enabled ?? prev.ollama_enabled,
      ollama_endpoint: settings.ollama_endpoint ?? prev.ollama_endpoint,
      ollama_model: settings.ollama_model ?? prev.ollama_model,
      ollama_role: settings.ollama_role ?? prev.ollama_role,
      ollama_timeout_seconds: settings.ollama_timeout_seconds ?? prev.ollama_timeout_seconds,
      ollama_extract_enabled: settings.ollama_extract_enabled ?? prev.ollama_extract_enabled,
      ollama_post_mode: settings.ollama_post_mode ?? prev.ollama_post_mode,
      ollama_post_model: settings.ollama_post_model ?? prev.ollama_post_model,
      ollama_video_mode: settings.ollama_video_mode ?? prev.ollama_video_mode,
      ollama_video_model: settings.ollama_video_model ?? prev.ollama_video_model,
      daily_commodity_enabled: settings.daily_commodity_enabled ?? prev.daily_commodity_enabled,
      daily_commodity_window_start: settings.daily_commodity_window_start ?? prev.daily_commodity_window_start,
      daily_commodity_window_end: settings.daily_commodity_window_end ?? prev.daily_commodity_window_end,
      daily_commodity_timezone: settings.daily_commodity_timezone ?? prev.daily_commodity_timezone,
      daily_commodity_items: settings.daily_commodity_items ?? prev.daily_commodity_items,
      daily_commodity_widget_duration: settings.daily_commodity_widget_duration ?? prev.daily_commodity_widget_duration,
      fb_post_auto_image: settings.fb_post_auto_image ?? prev.fb_post_auto_image,
      fb_post_image_aspect: settings.fb_post_image_aspect ?? prev.fb_post_image_aspect,
      fb_post_image_theme: settings.fb_post_image_theme ?? prev.fb_post_image_theme,
      webhook_enabled: settings.webhook_enabled ?? prev.webhook_enabled,
      webhook_secret: settings.webhook_secret ?? prev.webhook_secret,
      webhook_default_action: settings.webhook_default_action ?? prev.webhook_default_action,
      brand_name: settings.brand_name ?? prev.brand_name,
      brand_short: settings.brand_short ?? prev.brand_short,
      brand_domain: settings.brand_domain ?? prev.brand_domain,
    }));
  }, [settings]);

  const [showKey, setShowKey] = useState(false);
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);
  const [webhookCopied, setWebhookCopied] = useState<string | null>(null);
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);
  const [webhookTestMsg, setWebhookTestMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeProfileId, setActiveProfileId] = useState<string>('default');

  useEffect(() => {
    if (typeof document !== 'undefined') {
      const match = document.cookie.match(/(?:^|;\s*)active_profile_id=([^;]+)/);
      if (match && match[1]) {
        setActiveProfileId(decodeURIComponent(match[1]));
      }
    }
  }, []);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRunningDailyCommodity, setIsRunningDailyCommodity] = useState(false);
  const [dailyCommodityMsg, setDailyCommodityMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isOpeningBrowser, setIsOpeningBrowser] = useState(false);
  const [browserMsg, setBrowserMsg] = useState<string | null>(null);

  // TikTok session states
  const [tiktokStatus, setTiktokStatus] = useState<{ loggedIn: boolean; username?: string; message: string }>({
    loggedIn: false,
    message: lang === 'vi' ? 'Đang kiểm tra...' : 'Checking...',
  });
  const [isOpeningTiktok, setIsOpeningTiktok] = useState(false);
  const [tiktokMsg, setTiktokMsg] = useState<string | null>(null);

  const fetchTiktokStatus = async () => {
    try {
      const res = await fetch('/api/tiktok-session');
      const data = await res.json();
      if (data.status) {
        setTiktokStatus(data.status);
      }
    } catch { }
  };

  useEffect(() => {
    fetchTiktokStatus();
  }, []);

  const handleOpenTiktokBrowser = async () => {
    setIsOpeningTiktok(true);
    setTiktokMsg(null);
    try {
      const res = await fetch('/api/tiktok-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (data.success) {
        setTiktokMsg(lang === 'vi' ? 'Trình duyệt TikTok đang mở...' : 'TikTok browser is opening...');
        setTimeout(() => setTiktokMsg(null), 8000);
        setTimeout(fetchTiktokStatus, 10000);
      } else {
        setTiktokMsg(data.error || (lang === 'vi' ? 'Không thể mở trình duyệt' : 'Could not open browser'));
      }
    } catch (err: any) {
      setTiktokMsg((lang === 'vi' ? 'Lỗi kết nối: ' : 'Connection error: ') + err.message);
    } finally {
      setIsOpeningTiktok(false);
    }
  };

  // YouTube session states
  const [youtubeStatus, setYoutubeStatus] = useState<{ loggedIn: boolean; message: string; channelUrl?: string }>({
    loggedIn: false,
    message: lang === 'vi' ? 'Đang kiểm tra...' : 'Checking...',
  });
  const [isOpeningYouTube, setIsOpeningYouTube] = useState(false);
  const [youtubeMsg, setYoutubeMsg] = useState<string | null>(null);

  const fetchYouTubeStatus = async () => {
    try {
      const res = await fetch('/api/youtube-session');
      const data = await res.json();
      if (data.status) {
        setYoutubeStatus(data.status);
      }
    } catch { }
  };

  useEffect(() => {
    fetchYouTubeStatus();
  }, []);

  const handleOpenYouTubeBrowser = async () => {
    setIsOpeningYouTube(true);
    setYoutubeMsg(null);
    try {
      const res = await fetch('/api/youtube-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: form.youtube_channel_url || undefined }),
      });
      const data = await res.json();
      if (data.success) {
        setYoutubeMsg(lang === 'vi' ? 'Trình duyệt YouTube đang mở...' : 'YouTube browser is opening...');
        setTimeout(() => setYoutubeMsg(null), 8000);
        setTimeout(fetchYouTubeStatus, 10000);
      } else {
        setYoutubeMsg(data.error || (lang === 'vi' ? 'Không thể mở trình duyệt' : 'Could not open browser'));
      }
    } catch (err: any) {
      setYoutubeMsg((lang === 'vi' ? 'Lỗi kết nối: ' : 'Connection error: ') + err.message);
    } finally {
      setIsOpeningYouTube(false);
    }
  };

  // Zalo session states
  const [zaloStatus, setZaloStatus] = useState<{ loggedIn: boolean; message: string }>({
    loggedIn: false,
    message: lang === 'vi' ? 'Đang kiểm tra...' : 'Checking...',
  });
  const [isOpeningZalo, setIsOpeningZalo] = useState(false);
  const [zaloMsg, setZaloMsg] = useState<string | null>(null);

  const fetchZaloStatus = async () => {
    try {
      const res = await fetch('/api/zalo-session');
      const data = await res.json();
      if (data.status) {
        setZaloStatus(data.status);
      }
    } catch { }
  };

  useEffect(() => {
    fetchZaloStatus();
  }, []);

  const handleOpenZaloBrowser = async () => {
    setIsOpeningZalo(true);
    setZaloMsg(null);
    try {
      const res = await fetch('/api/zalo-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (data.success) {
        setZaloMsg(lang === 'vi' ? 'Trình duyệt Zalo Video đang mở...' : 'Zalo Video browser is opening...');
        setTimeout(() => setZaloMsg(null), 8000);
        setTimeout(fetchZaloStatus, 10000);
      } else {
        setZaloMsg(data.error || (lang === 'vi' ? 'Không thể mở trình duyệt' : 'Could not open browser'));
      }
    } catch (err: any) {
      setZaloMsg((lang === 'vi' ? 'Lỗi kết nối: ' : 'Connection error: ') + err.message);
    } finally {
      setIsOpeningZalo(false);
    }
  };

  // Notification states
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);
  const [telegramTestMsg, setTelegramTestMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [showTelegramToken, setShowTelegramToken] = useState(false);
  const [isTestingSlack, setIsTestingSlack] = useState(false);
  const [slackTestMsg, setSlackTestMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Ollama states
  const [isTestingOllama, setIsTestingOllama] = useState(false);
  const [ollamaTestMsg, setOllamaTestMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const handleTestOllama = async () => {
    setIsTestingOllama(true);
    setOllamaTestMsg(null);
    try {
      const res = await fetch('/api/settings/ollama-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: form.ollama_endpoint,
          model: form.ollama_model,
        }),
      });
      const data = await res.json();
      if (data.success && data.hasRequestedModel) {
        setOllamaTestMsg({
          type: 'success',
          text: data.message || (lang === 'vi' ? 'Kết nối Ollama thành công!' : 'Ollama connection successful!'),
        });
      } else {
        setOllamaTestMsg({
          type: 'error',
          text: data.message || (lang === 'vi' ? 'Không thể kết nối đến Ollama' : 'Cannot connect to Ollama'),
        });
      }
    } catch (err: any) {
      setOllamaTestMsg({
        type: 'error',
        text: (lang === 'vi' ? 'Lỗi: ' : 'Error: ') + (err.message || 'Unknown error'),
      });
    } finally {
      setIsTestingOllama(false);
    }
  };

  useEffect(() => {
    if (isBrowserNotificationSupported()) {
      setNotificationPermission(getBrowserNotificationPermission());
    }
  }, []);

  const handleRequestBrowserPermission = async () => {
    const perm = await requestBrowserNotificationPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      await showBrowserNotification(lang === 'vi' ? '🔔 TrendPulse - Đã kích hoạt thông báo!' : '🔔 TrendPulse - Notifications Activated!', {
        body: lang === 'vi' ? 'Thông báo đẩy trình duyệt đã sẵn sàng nhận kết quả đăng bài & Reel.' : 'Browser push notifications are ready for post & reel updates.',
      });
    }
  };

  const handleTestBrowserNotification = async () => {
    const success = await showBrowserNotification(lang === 'vi' ? '🔔 TrendPulse - Thử nghiệm thông báo đẩy' : '🔔 TrendPulse - Push Notification Test', {
      body: lang === 'vi' ? 'Thông báo hoạt động tốt! Bạn sẽ nhận được tin nhắn khi đăng bài thành công hoặc gặp sự cố.' : 'Notifications work properly! You will receive alerts on publishing success or errors.',
      url: typeof window !== 'undefined' ? window.location.origin : undefined,
    });
    if (!success && notificationPermission !== 'granted') {
      await handleRequestBrowserPermission();
    }
  };

  const handleTestTelegramNotification = async () => {
    if (!form.telegram_bot_token.trim() || !form.telegram_chat_id.trim()) {
      setTelegramTestMsg({
        text: lang === 'vi' ? 'Vui lòng nhập cả Telegram Bot Token và Chat ID trước.' : 'Please enter both Telegram Bot Token and Chat ID.',
        type: 'error',
      });
      return;
    }

    setIsTestingTelegram(true);
    setTelegramTestMsg(null);
    try {
      const res = await fetch('/api/notifications/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'telegram',
          botToken: form.telegram_bot_token.trim(),
          chatId: form.telegram_chat_id.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setTelegramTestMsg({ text: data.message, type: 'success' });
      } else {
        setTelegramTestMsg({ text: data.error || data.message || (lang === 'vi' ? 'Lỗi gửi tin nhắn Telegram' : 'Error sending Telegram message'), type: 'error' });
      }
    } catch (err: any) {
      setTelegramTestMsg({ text: (lang === 'vi' ? 'Lỗi kết nối: ' : 'Connection error: ') + err.message, type: 'error' });
    } finally {
      setIsTestingTelegram(false);
    }
  };

  const handleTestSlackNotification = async () => {
    if (!form.slack_webhook_url.trim()) {
      setSlackTestMsg({
        text: lang === 'vi' ? 'Vui lòng nhập Slack Incoming Webhook URL trước.' : 'Please enter Slack Incoming Webhook URL.',
        type: 'error',
      });
      return;
    }

    setIsTestingSlack(true);
    setSlackTestMsg(null);
    try {
      const res = await fetch('/api/notifications/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'slack',
          webhookUrl: form.slack_webhook_url.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSlackTestMsg({ text: data.message, type: 'success' });
      } else {
        setSlackTestMsg({ text: data.error || data.message || (lang === 'vi' ? 'Lỗi gửi tin nhắn Slack' : 'Error sending Slack message'), type: 'error' });
      }
    } catch (err: any) {
      setSlackTestMsg({ text: (lang === 'vi' ? 'Lỗi kết nối: ' : 'Connection error: ') + err.message, type: 'error' });
    } finally {
      setIsTestingSlack(false);
    }
  };

  // Storage cleanup states
  const [storageStats, setStorageStats] = useState<{
    screenshots: { count: number; sizeFormatted: string };
    videos: { count: number; sizeFormatted: string };
    totalCount: number;
    totalFormatted: string;
    postsCount?: number;
    reelsCount?: number;
    trendsCount?: number;
  } | null>(null);
  const [isLoadingStorage, setIsLoadingStorage] = useState(false);
  const [isCleaningStorage, setIsCleaningStorage] = useState(false);
  const [isDeletingPosts, setIsDeletingPosts] = useState(false);
  const [isDeletingReels, setIsDeletingReels] = useState(false);
  const [isDeletingTrends, setIsDeletingTrends] = useState(false);
  const [storageMsg, setStorageMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [showConfirmClean, setShowConfirmClean] = useState(false);
  const [showConfirmDeletePosts, setShowConfirmDeletePosts] = useState(false);
  const [showConfirmDeleteReels, setShowConfirmDeleteReels] = useState(false);
  const [showConfirmDeleteTrends, setShowConfirmDeleteTrends] = useState(false);

  const fetchStorageStats = async () => {
    setIsLoadingStorage(true);
    try {
      const res = await fetch('/api/storage/clean');
      const data = await res.json();
      if (data.success) {
        setStorageStats(data);
      }
    } catch { }
    finally {
      setIsLoadingStorage(false);
    }
  };

  useEffect(() => {
    fetchStorageStats();
  }, []);

  const handleCleanStorage = async () => {
    setIsCleaningStorage(true);
    setStorageMsg(null);
    try {
      const res = await fetch('/api/storage/clean', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setStorageMsg({ text: data.message, type: 'success' });
        setShowConfirmClean(false);
        fetchStorageStats();
        if (onRefreshData) onRefreshData();
      } else {
        setStorageMsg({ text: data.error || (lang === 'vi' ? 'Lỗi khi dọn dẹp' : 'Error cleaning up'), type: 'error' });
      }
    } catch (err: any) {
      setStorageMsg({ text: (lang === 'vi' ? 'Lỗi: ' : 'Error: ') + err.message, type: 'error' });
    } finally {
      setIsCleaningStorage(false);
    }
  };

  const handleCleanOldReels = async () => {
    setIsCleaningStorage(true);
    setStorageMsg(null);
    try {
      const res = await fetch('/api/storage/clean', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'old_reels', days: 1 }),
      });
      const data = await res.json();
      if (data.success) {
        setStorageMsg({ text: data.message, type: 'success' });
        fetchStorageStats();
        if (onRefreshData) onRefreshData();
      } else {
        setStorageMsg({ text: data.error || (lang === 'vi' ? 'Lỗi khi dọn dẹp Reel cũ' : 'Error cleaning old Reels'), type: 'error' });
      }
    } catch (err: any) {
      setStorageMsg({ text: (lang === 'vi' ? 'Lỗi: ' : 'Error: ') + err.message, type: 'error' });
    } finally {
      setIsCleaningStorage(false);
    }
  };

  const handleDeleteAllPosts = async () => {
    setIsDeletingPosts(true);
    setStorageMsg(null);
    try {
      const res = await fetch('/api/posts?status=all', { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setStorageMsg({
          text: data.message || (lang === 'vi' ? 'Đã xóa tất cả bài viết thành công!' : 'All posts deleted successfully!'),
          type: 'success',
        });
        setShowConfirmDeletePosts(false);
        fetchStorageStats();
        if (onRefreshData) onRefreshData();
      } else {
        setStorageMsg({ text: data.error || (lang === 'vi' ? 'Lỗi khi xóa bài viết' : 'Error deleting posts'), type: 'error' });
      }
    } catch (err: any) {
      setStorageMsg({ text: (lang === 'vi' ? 'Lỗi: ' : 'Error: ') + err.message, type: 'error' });
    } finally {
      setIsDeletingPosts(false);
    }
  };

  const handleDeleteAllReels = async () => {
    setIsDeletingReels(true);
    setStorageMsg(null);
    try {
      const res = await fetch('/api/reels?all=true', { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setStorageMsg({
          text: data.message || (lang === 'vi' ? 'Đã xóa tất cả Reels thành công!' : 'All reels deleted successfully!'),
          type: 'success',
        });
        setShowConfirmDeleteReels(false);
        fetchStorageStats();
        if (onRefreshData) onRefreshData();
      } else {
        setStorageMsg({ text: data.error || (lang === 'vi' ? 'Lỗi khi xóa Reels' : 'Error deleting Reels'), type: 'error' });
      }
    } catch (err: any) {
      setStorageMsg({ text: (lang === 'vi' ? 'Lỗi: ' : 'Error: ') + err.message, type: 'error' });
    } finally {
      setIsDeletingReels(false);
    }
  };

  const handleDeleteAllTrends = async () => {
    setIsDeletingTrends(true);
    setStorageMsg(null);
    try {
      const res = await fetch('/api/trends?all=true', { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setStorageMsg({
          text: data.message || (lang === 'vi' ? 'Đã xóa tất cả xu hướng thành công!' : 'All trends deleted successfully!'),
          type: 'success',
        });
        setShowConfirmDeleteTrends(false);
        fetchStorageStats();
        if (onRefreshData) onRefreshData();
      } else {
        setStorageMsg({ text: data.error || (lang === 'vi' ? 'Lỗi khi xóa xu hướng' : 'Error deleting trends'), type: 'error' });
      }
    } catch (err: any) {
      setStorageMsg({ text: (lang === 'vi' ? 'Lỗi: ' : 'Error: ') + err.message, type: 'error' });
    } finally {
      setIsDeletingTrends(false);
    }
  };

  const parseDailyCommodityItems = (): string[] => {
    try {
      const parsed = JSON.parse(form.daily_commodity_items || '["gold","oil"]');
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : ['gold', 'oil'];
    } catch {
      return ['gold', 'oil'];
    }
  };

  const toggleDailyCommodityItem = (item: 'gold' | 'oil' | 'gas') => {
    const current = parseDailyCommodityItems();
    const exists = current.includes(item);
    let next: string[];
    if (exists) {
      if (current.length <= 1) return; // Keep at least 1 commodity selected
      next = current.filter((x) => x !== item);
    } else {
      next = [...current, item];
    }
    setForm({ ...form, daily_commodity_items: JSON.stringify(next) });
  };

  const handleRunDailyCommodityNow = async (forcePublish = false) => {
    setIsRunningDailyCommodity(true);
    setDailyCommodityMsg(null);
    try {
      const res = await fetch('/api/daily-commodity/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commodities: parseDailyCommodityItems(),
          force: true,
          forcePublish,
          ignoreWindow: true,
        }),
      });
      const data = await res.json();
      if (data.success) {
        const processed = data.result?.processed ?? 0;
        setDailyCommodityMsg({
          type: 'success',
          text:
            lang === 'vi'
              ? `Đã tạo thành công Post + Reel cho ${processed} danh mục (${parseDailyCommodityItems().join(', ').toUpperCase()})!`
              : `Successfully created Post + Reel for ${processed} commodities!`,
        });
      } else {
        setDailyCommodityMsg({
          type: 'error',
          text: data.error || data.result?.reason || (lang === 'vi' ? 'Chạy bản tin sáng thất bại.' : 'Daily briefing failed.'),
        });
      }
    } catch (err: any) {
      setDailyCommodityMsg({
        type: 'error',
        text: (lang === 'vi' ? 'Lỗi kết nối: ' : 'Request error: ') + err.message,
      });
    } finally {
      setIsRunningDailyCommodity(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    await onSaveSettings({
      ...form,
      fb_target_type: 'page',
      fb_target_url: 'https://business.facebook.com/latest/composer',
    });
    setIsSaving(false);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const handleOpenFanpageBrowser = async () => {
    setIsOpeningBrowser(true);
    setBrowserMsg(null);
    try {
      const assetId = (form.fb_asset_id || '').trim();
      const target = assetId
        ? `https://business.facebook.com/latest/composer?asset_id=${encodeURIComponent(assetId)}`
        : 'https://business.facebook.com/latest/composer';
      const res = await fetch('/api/fb-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      const data = await res.json();
      if (data.success) {
        setBrowserMsg(lang === 'vi' ? 'Trình duyệt đang được mở...' : 'Browser is opening...');
        setTimeout(() => setBrowserMsg(null), 6000);
        if (onRefreshData) onRefreshData();
      } else {
        onConnectFb(target);
      }
    } catch {
      const assetId = (form.fb_asset_id || '').trim();
      onConnectFb(
        assetId
          ? `https://business.facebook.com/latest/composer?asset_id=${encodeURIComponent(assetId)}`
          : 'https://business.facebook.com/latest/composer'
      );
    } finally {
      setIsOpeningBrowser(false);
    }
  };

  const sections = [
    { id: 'all', label: lang === 'vi' ? 'Tất cả' : 'All', icon: Layers },
    { id: 'social', label: lang === 'vi' ? 'Kênh đăng' : 'Channels', icon: Send },
    { id: 'notifications', label: lang === 'vi' ? 'Thông báo' : 'Notifications', icon: Bell },
    { id: 'ai', label: 'Gemini AI', icon: Sparkles },
    { id: 'webhook', label: 'Webhook', icon: Webhook },
    { id: 'storage', label: lang === 'vi' ? 'Bộ nhớ' : 'Storage', icon: Trash2 },
    { id: 'security', label: lang === 'vi' ? 'Bảo mật' : 'Security', icon: Lock },
    { id: 'backup', label: lang === 'vi' ? 'Sao lưu' : 'Backup', icon: HardDrive },
    { id: 'pwa', label: 'App PWA', icon: Smartphone },
  ] as const;

  return (
    <div className="max-w-4xl mx-auto space-y-3.5 sm:space-y-6">
      {/* Settings Top-level Sub-tabs Navigation */}
      <div className="flex items-center gap-1 sm:gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-[var(--app-border)] text-xs font-semibold overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setSubTab('general')}
          className={`flex-1 py-2 px-2.5 sm:px-3 rounded-lg flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 sm:shrink ${
            subTab === 'general'
              ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <SettingsIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>{lang === 'vi' ? 'Cài đặt' : 'General'}</span>
          <span className="hidden sm:inline">{lang === 'vi' ? ' chung' : ' Settings'}</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('templates')}
          className={`flex-1 py-2 px-2.5 sm:px-3 rounded-lg flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 sm:shrink ${
            subTab === 'templates'
              ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Palette className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>{lang === 'vi' ? 'Mẫu Video' : 'Templates'}</span>
          <span className="hidden sm:inline">{lang === 'vi' ? ' Reel' : ''}</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('logs')}
          className={`flex-1 py-2 px-2.5 sm:px-3 rounded-lg flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 sm:shrink ${
            subTab === 'logs'
              ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>{lang === 'vi' ? 'Nhật ký' : 'Logs'}</span>
          <span className="hidden sm:inline">{lang === 'vi' ? ' hệ thống' : ' System'}</span>
          {logs && logs.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-[10px] font-mono leading-none">
              {logs.length}
            </span>
          )}
        </button>
      </div>

      {subTab === 'templates' ? (
        <div className="pt-2">
          <TemplatesTab onNotify={onNotify} />
        </div>
      ) : subTab === 'logs' ? (
        <div className="pt-2">
          <LogsTab
            logs={logs || []}
            onClearLogs={onClearLogs || (async () => {})}
            limit={logsLimit || '100'}
            onLimitChange={onLogsLimitChange || (() => {})}
            onRefresh={onRefreshLogs || (async () => {})}
            isLoading={isLoadingLogs}
          />
        </div>
      ) : (
        <div className="space-y-3.5 sm:space-y-6 pb-20 md:pb-24">
      {/* Category Pills Header on Mobile & Desktop */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] sm:top-[calc(4rem+env(safe-area-inset-top,0px))] z-30 p-1.5 rounded-2xl app-card backdrop-blur-xl shadow-xs flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {sections.map((sec) => {
            const Icon = sec.icon;
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`btn btn-sm ${isActive
                  ? 'btn-primary'
                  : 'btn-ghost text-slate-500'
                  }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
        {/* SECTION: FACEBOOK FANPAGE */}
        {(activeSection === 'all' || activeSection === 'social') && (
          <div className="p-4 sm:p-6 rounded-2xl app-card shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 sm:pb-4 border-b border-[var(--app-border)]">
              <div className="flex items-center gap-2.5 sm:gap-3.5">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 dark:bg-blue-600/15 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 flex items-center justify-center shadow-xs shrink-0">
                  <FacebookIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-inherit">{t('settings_target_title')}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('settings_target_desc')}</p>
                </div>
              </div>

              <div className="self-start sm:self-auto px-2.5 py-0.5 rounded-full text-xs font-semibold app-tag shrink-0">
                {fbStatus.loggedIn ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    {lang === 'vi' ? '● Đã kết nối' : '● Connected'}
                  </span>
                ) : (
                  <span className="text-slate-400">
                    {lang === 'vi' ? '○ Chưa kết nối' : '○ Disconnected'}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-4">
              {/* Facebook Asset ID (Meta Business Suite ?asset_id=) */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between gap-2 flex-wrap">
                  <span>{lang === 'vi' ? 'Facebook Asset ID (asset_id)' : 'Facebook Asset ID (asset_id)'}</span>
                  <span className="text-[11px] text-slate-400 font-normal">
                    {lang === 'vi' ? 'Tuỳ chọn — dùng cho Meta Business Suite' : 'Optional — for Meta Business Suite'}
                  </span>
                </label>
                <input
                  type="text"
                  value={form.fb_asset_id || ''}
                  onChange={(e) => setForm({ ...form, fb_asset_id: e.target.value })}
                  placeholder="102345678901234"
                  className="w-full h-9 px-3 app-input rounded-lg text-xs font-mono placeholder-slate-400 focus:outline-hidden focus:border-indigo-500"
                />
                <p className="text-[11px] text-slate-400">
                  💡 {lang === 'vi'
                    ? 'Nếu nhập giá trị này, hệ thống sẽ tự động gắn ?asset_id=... vào mọi URL business.facebook.com khi mở trình duyệt, đăng bài và đăng Reel để chọn đúng Fanpage.'
                    : 'When set, ?asset_id=... is automatically appended to all business.facebook.com URLs when opening browser, publishing posts, and posting Reels.'}
                </p>
              </div>

              {/* Auto Post Facebook Reel toggle */}
              <div className="flex items-center justify-between p-3 rounded-xl app-tag">
                <div className="space-y-0.5">
                  <span className="text-xs font-bold text-inherit">
                    {lang === 'vi' ? 'Tự động đăng lên Facebook Reels khi tạo Video' : 'Auto post to Facebook Reels when generating Video'}
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'vi'
                      ? 'Khi hệ thống tự động render video ngắn 9:16, tự động xuất bản video lên Facebook Reels.'
                      : 'Automatically publish video to Facebook Reels when generating 9:16 video.'}
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={form.fb_reel_auto_post === 'true'}
                    onChange={(e) => setForm({ ...form, fb_reel_auto_post: e.target.checked ? 'true' : 'false' })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-blue-600"></div>
                </label>
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleOpenFanpageBrowser}
                  disabled={isOpeningBrowser}
                  className="btn btn-md btn-primary"
                >
                  <FacebookIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>
                    {isOpeningBrowser
                      ? (lang === 'vi' ? 'Đang mở trình duyệt...' : 'Opening browser...')
                      : (lang === 'vi' ? 'Mở trình duyệt Facebook' : 'Open Facebook Browser')}
                  </span>
                </button>

                {browserMsg && (
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium animate-in fade-in">
                    ✓ {browserMsg}
                  </span>
                )}
                {!browserMsg && fbStatus.message && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    ({fbStatus.message})
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SECTION 2B: TIKTOK INTEGRATION */}
        {(activeSection === 'all' || activeSection === 'social') && (
          <div className="p-4 sm:p-6 rounded-2xl app-card shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 sm:pb-4 border-b border-[var(--app-border)]">
              <div className="flex items-center gap-2.5 sm:gap-3.5">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-rose-50 dark:bg-rose-600/15 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center shadow-xs shrink-0">
                  <TikTokIcon className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-inherit">
                    {lang === 'vi' ? 'Tài khoản TikTok' : 'TikTok Account'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'vi'
                      ? 'Đăng nhập để tự động tải và đăng video lên TikTok khi xuất bản Reel'
                      : 'Login to auto upload and publish video to TikTok when posting Reel'}
                  </p>
                </div>
              </div>

              <div className="self-start sm:self-auto px-2.5 py-0.5 rounded-full text-xs font-semibold app-tag shrink-0">
                {tiktokStatus.loggedIn ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    {lang === 'vi' ? '● Đã kết nối' : '● Connected'}
                  </span>
                ) : (
                  <span className="text-slate-400">
                    {lang === 'vi' ? '○ Chưa kết nối' : '○ Disconnected'}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-4">
              {/* Toggle Tự động đăng Reel lên TikTok */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-[var(--app-border)]">
                <div className="space-y-0.5 pr-4">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'vi' ? 'Tự động đăng lên TikTok khi xuất bản Reel' : 'Auto post to TikTok when posting Reel'}
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'vi'
                      ? 'Mỗi khi xuất bản Reel thành công lên Facebook, hệ thống sẽ tự động đồng bộ đăng lên kênh TikTok của bạn.'
                      : 'When publishing Reel to Facebook, automatically post it to your TikTok channel as well.'}
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={form.tiktok_auto_post === 'true'}
                    onChange={(e) => setForm({ ...form, tiktok_auto_post: e.target.checked ? 'true' : 'false' })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-rose-500"></div>
                </label>
              </div>

              {/* Status message */}
              {tiktokStatus.message && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-800/40 p-2.5 rounded-lg border border-[var(--app-border)]">
                  💡 {tiktokStatus.message}
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-1 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleOpenTiktokBrowser}
                  disabled={isOpeningTiktok}
                  className="btn btn-md bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs border-rose-500 shadow-xs"
                >
                  <TikTokIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>
                    {isOpeningTiktok
                      ? (lang === 'vi' ? 'Đang mở trình duyệt...' : 'Opening browser...')
                      : (lang === 'vi' ? 'Mở trình duyệt đăng nhập TikTok' : 'Open TikTok Login Browser')}
                  </span>
                </button>

                {tiktokMsg && (
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium animate-in fade-in">
                    ✓ {tiktokMsg}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SECTION: YOUTUBE SHORTS INTEGRATION */}
        {(activeSection === 'all' || activeSection === 'social') && (
          <div className="p-4 sm:p-6 rounded-2xl app-card shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 sm:pb-4 border-b border-[var(--app-border)]">
              <div className="flex items-center gap-2.5 sm:gap-3.5">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-red-50 dark:bg-red-600/15 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 flex items-center justify-center shadow-xs shrink-0">
                  <YouTubeIcon className="w-5 h-5 sm:w-6 sm:h-6 text-red-600" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-inherit">
                    {lang === 'vi' ? 'Kết nối YouTube Studio & Shorts' : 'YouTube Studio & Shorts Integration'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'vi'
                      ? 'Dùng chung session trình duyệt hiện tại. Tự động kiểm tra và switch account sang đúng kênh đã cài đặt.'
                      : 'Uses current shared browser profile. Automatically verifies and switches account to configured channel handle.'}
                  </p>
                </div>
              </div>

              <div className="self-start sm:self-auto px-2.5 py-0.5 rounded-full text-xs font-semibold app-tag shrink-0">
                {youtubeStatus.loggedIn ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    {lang === 'vi' ? '● Đã kết nối' : '● Connected'}
                  </span>
                ) : (
                  <span className="text-slate-400">
                    {lang === 'vi' ? '○ Chưa kết nối' : '○ Disconnected'}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-4">
              {/* Channel URL / Handle input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                  <span>{lang === 'vi' ? 'Link kênh YouTube (Channel URL / Handle)' : 'YouTube Channel URL / Handle'}</span>
                  <span className="text-[11px] text-slate-400 font-normal">Ví dụ: https://www.youtube.com/@kenhtaichinh</span>
                </label>
                <input
                  type="text"
                  value={form.youtube_channel_url || ''}
                  onChange={(e) => setForm({ ...form, youtube_channel_url: e.target.value })}
                  placeholder="https://www.youtube.com/@channel-handle"
                  className="w-full h-9 px-3 app-input rounded-lg text-xs font-mono placeholder-slate-400 focus:outline-hidden focus:border-indigo-500"
                />
                <p className="text-[11px] text-slate-400">
                  💡 {lang === 'vi'
                    ? 'Khi post short video, Playwright sẽ mở link này, click [aria-label="Account menu"] để check [id="channel-handle"]. Nếu chưa khớp sẽ tự động bấm "Switch account" để chuyển sang đúng kênh của bạn.'
                    : 'When posting shorts, Playwright opens this link, checks [id="channel-handle"] under Account menu, and clicks "Switch account" if not matched.'}
                </p>
              </div>

              {/* Toggle Tự động đăng Reel lên YouTube Shorts */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-[var(--app-border)]">
                <div className="space-y-0.5 pr-4">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'vi' ? 'Tự động đăng lên YouTube Shorts khi xuất bản Reel' : 'Auto post to YouTube Shorts when posting Reel'}
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'vi'
                      ? 'Mỗi khi xuất bản Reel, hệ thống sẽ tự động đồng bộ đăng lên kênh YouTube Shorts kèm hashtag #Shorts.'
                      : 'When publishing Reel, automatically post it as YouTube Shorts with #Shorts hashtag.'}
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={form.youtube_auto_post === 'true'}
                    onChange={(e) => setForm({ ...form, youtube_auto_post: e.target.checked ? 'true' : 'false' })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-red-600"></div>
                </label>
              </div>

              {/* Status message */}
              {youtubeStatus.message && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-800/40 p-2.5 rounded-lg border border-[var(--app-border)]">
                  💡 {youtubeStatus.message}
                </div>
              )}

              {/* Action Button */}
              <div className="pt-1 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleOpenYouTubeBrowser}
                  disabled={isOpeningYouTube}
                  className="btn btn-md bg-red-600 hover:bg-red-700 text-white font-semibold text-xs border-red-500 shadow-xs"
                >
                  <YouTubeIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>
                    {isOpeningYouTube
                      ? (lang === 'vi' ? 'Đang mở trình duyệt...' : 'Opening browser...')
                      : (lang === 'vi' ? 'Mở trình duyệt quản lý kênh YouTube' : 'Open YouTube Channel Browser')}
                  </span>
                </button>

                {youtubeMsg && (
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium animate-in fade-in">
                    ✓ {youtubeMsg}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SECTION: ZALO VIDEO INTEGRATION */}
        {(activeSection === 'all' || activeSection === 'social') && (
          <div className="p-4 sm:p-6 rounded-2xl app-card shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 sm:pb-4 border-b border-[var(--app-border)]">
              <div className="flex items-center gap-2.5 sm:gap-3.5">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 dark:bg-blue-600/15 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 flex items-center justify-center shadow-xs shrink-0">
                  <ZaloIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-inherit">
                    {lang === 'vi' ? 'Kết nối Zalo Video Creator' : 'Zalo Video Creator Integration'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'vi'
                      ? 'Dùng chung session trình duyệt hiện tại. Đăng nhập tại video.zalo.me/creator/video để đăng video và bình luận tự động.'
                      : 'Uses current shared browser profile. Log in at video.zalo.me/creator/video to auto post video and comment.'}
                  </p>
                </div>
              </div>

              <div className="self-start sm:self-auto px-2.5 py-0.5 rounded-full text-xs font-semibold app-tag shrink-0">
                {zaloStatus.loggedIn ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    {lang === 'vi' ? '● Đã kết nối' : '● Connected'}
                  </span>
                ) : (
                  <span className="text-slate-400">
                    {lang === 'vi' ? '○ Chưa kết nối' : '○ Disconnected'}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-4">
              {/* Toggle Tự động đăng Reel lên Zalo Video */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-[var(--app-border)]">
                <div className="space-y-0.5 pr-4">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'vi' ? 'Tự động đăng lên Zalo Video khi xuất bản Reel' : 'Auto post to Zalo Video when posting Reel'}
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'vi'
                      ? 'Mỗi khi xuất bản Reel, hệ thống sẽ tự động đồng bộ đăng lên kênh Zalo Video Creator.'
                      : 'When publishing Reel, automatically post it to Zalo Video Creator channel.'}
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={form.zalo_auto_post === 'true'}
                    onChange={(e) => setForm({ ...form, zalo_auto_post: e.target.checked ? 'true' : 'false' })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {/* Status message */}
              {zaloStatus.message && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-800/40 p-2.5 rounded-lg border border-[var(--app-border)]">
                  💡 {zaloStatus.message}
                </div>
              )}

              {/* Action Button */}
              <div className="pt-1 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleOpenZaloBrowser}
                  disabled={isOpeningZalo}
                  className="btn btn-md bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs border-blue-500 shadow-xs"
                >
                  <ZaloIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>
                    {isOpeningZalo
                      ? (lang === 'vi' ? 'Đang mở trình duyệt...' : 'Opening browser...')
                      : (lang === 'vi' ? 'Mở trình duyệt đăng nhập Zalo Video' : 'Open Zalo Video Login Browser')}
                  </span>
                </button>

                {zaloMsg && (
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium animate-in fade-in">
                    ✓ {zaloMsg}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SECTION: PUSH NOTIFICATIONS (Browser & Telegram) */}
        {(activeSection === 'all' || activeSection === 'notifications') && (
          <div className="p-4 sm:p-6 rounded-2xl app-card shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 sm:pb-4 border-b border-[var(--app-border)]">
              <div className="flex items-center gap-2.5 sm:gap-3.5">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-50 dark:bg-purple-600/15 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-500/30 flex items-center justify-center shadow-xs shrink-0">
                  <Bell className="w-4 h-4 sm:w-5 sm:h-5 text-purple-500" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-inherit">
                    {lang === 'vi' ? 'Thông báo đẩy (Push Notifications)' : 'Push Notifications'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'vi'
                      ? 'Nhận thông báo ngay lập tức qua Trình duyệt & Telegram khi đăng bài thành công hoặc thất bại'
                      : 'Get instant alerts via Browser & Telegram on post success or failure'}
                  </p>
                </div>
              </div>
            </div>

            {/* Notification Filter Preferences */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-[var(--app-border)]">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'vi' ? 'Thông báo khi THÀNH CÔNG' : 'Alert on SUCCESS'}
                  </span>
                  <p className="text-[10px] text-slate-400">
                    {lang === 'vi' ? 'Gửi thông báo khi bài viết hoặc video đăng xong' : 'Send notification when post or reel succeeds'}
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer ml-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={form.notify_on_success === 'true'}
                    onChange={(e) => setForm({ ...form, notify_on_success: e.target.checked ? 'true' : 'false' })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-emerald-500"></div>
                </label>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'vi' ? 'Thông báo khi THẤT BẠI' : 'Alert on FAILURE'}
                  </span>
                  <p className="text-[10px] text-slate-400">
                    {lang === 'vi' ? 'Gửi cảnh báo kèm lỗi khi đăng bài gặp sự cố' : 'Send error alert when post or reel fails'}
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer ml-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={form.notify_on_failure === 'true'}
                    onChange={(e) => setForm({ ...form, notify_on_failure: e.target.checked ? 'true' : 'false' })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-rose-500"></div>
                </label>
              </div>
            </div>

            {/* CHANNEL 1: Browser Web Push Notifications */}
            <div className="p-4 rounded-xl border border-[var(--app-border)] space-y-3 bg-white dark:bg-slate-900/60">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Smartphone className="w-4 h-4 text-indigo-500 shrink-0" />
                  <span className="text-xs sm:text-sm font-bold text-inherit truncate">
                    {lang === 'vi' ? '1. Thông báo đẩy trên Trình duyệt / Thiết bị' : '1. Browser / Device Push Notifications'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {notificationPermission === 'granted' ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800 whitespace-nowrap inline-flex items-center gap-1 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                      <span>{lang === 'vi' ? 'Đã cho phép' : 'Granted'}</span>
                    </span>
                  ) : notificationPermission === 'denied' ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-800 whitespace-nowrap inline-flex items-center gap-1 shrink-0">
                      <span className="font-bold">✕</span>
                      <span>{lang === 'vi' ? 'Bị chặn' : 'Blocked'}</span>
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-300 dark:border-amber-800 whitespace-nowrap inline-flex items-center gap-1 shrink-0">
                      <span className="font-bold">○</span>
                      <span>{lang === 'vi' ? 'Chưa cấp quyền' : 'Not Granted'}</span>
                    </span>
                  )}
                </div>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'vi'
                  ? 'Hiển thị thông báo native của hệ điều hành (macOS, Windows, Android, iOS PWA) ngay cả khi bạn đang mở tab khác hoặc chạy nền.'
                  : 'Displays OS-level native notifications (macOS, Windows, Android, iOS PWA) even when using other apps or running in background.'}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {notificationPermission !== 'granted' && (
                  <button
                    type="button"
                    onClick={handleRequestBrowserPermission}
                    className="btn btn-sm btn-primary"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Cấp quyền thông báo' : 'Grant Permission'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleTestBrowserNotification}
                  className="btn btn-sm btn-secondary"
                >
                  <Send className="w-3 h-3 text-indigo-500" />
                  <span>{lang === 'vi' ? 'Thử thông báo trình duyệt' : 'Test Browser Alert'}</span>
                </button>
              </div>
            </div>

            {/* CHANNEL 2: Telegram Bot Notifications */}
            <div className="p-4 rounded-xl border border-[var(--app-border)] space-y-3.5 bg-white dark:bg-slate-900/60">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-5 h-5 rounded-full bg-blue-500 text-white flex items-center justify-center font-bold text-[10px] shrink-0">
                    TG
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs sm:text-sm font-bold text-inherit truncate block sm:inline">
                      {lang === 'vi' ? '2. Thông báo qua Telegram Bot' : '2. Telegram Bot Notifications'}
                    </span>
                    <span className="sm:ml-2 text-[10px] text-slate-400 font-normal block sm:inline">
                      ({lang === 'vi' ? 'Khuyên dùng cho Cron / Chạy ngầm' : 'Recommended for Cron / Headless'})
                    </span>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
                  <input
                    type="checkbox"
                    checked={form.telegram_notify_enabled === 'true'}
                    onChange={(e) => setForm({ ...form, telegram_notify_enabled: e.target.checked ? 'true' : 'false' })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-blue-500"></div>
                </label>
              </div>

              {form.telegram_notify_enabled === 'true' && (
                <div className="space-y-3 pt-1 border-t border-[var(--app-border)] animate-in fade-in">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-inherit mb-1">
                        Telegram Bot Token <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showTelegramToken ? 'text' : 'password'}
                          value={form.telegram_bot_token}
                          onChange={(e) => setForm({ ...form, telegram_bot_token: e.target.value })}
                          placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz..."
                          className="w-full h-9 pl-3 pr-10 app-input rounded-lg text-xs font-mono placeholder-slate-400 focus:outline-hidden focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowTelegramToken(!showTelegramToken)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showTelegramToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-inherit mb-1">
                        Telegram Chat ID <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={form.telegram_chat_id}
                        onChange={(e) => setForm({ ...form, telegram_chat_id: e.target.value })}
                        placeholder={lang === 'vi' ? 'Ví dụ: 123456789 hoặc -100123456789' : 'Example: 123456789 or -100123456789'}
                        className="w-full h-9 px-3 app-input rounded-lg text-xs font-mono placeholder-slate-400 focus:outline-hidden focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Quick Guide */}
                  <div className="p-2.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/50 dark:border-blue-900/30 text-[11px] text-blue-900 dark:text-blue-300 space-y-1">
                    <div className="font-semibold flex items-center gap-1">
                      💡 {lang === 'vi' ? 'Cách lấy Bot Token và Chat ID trong 1 phút:' : 'How to get Bot Token & Chat ID:'}
                    </div>
                    <ol className="list-decimal list-inside space-y-0.5 text-[10.5px] opacity-90 pl-1">
                      <li>{lang === 'vi' ? 'Mở Telegram tìm @BotFather, gửi lệnh /newbot để tạo bot và copy Bot Token.' : 'Open Telegram, chat with @BotFather, send /newbot and copy Bot Token.'}</li>
                      <li>{lang === 'vi' ? 'Tìm bot của bạn và ấn Start. Sau đó mở @userinfobot để xem Chat ID của bạn.' : 'Search your bot and press Start. Then open @userinfobot to get your Chat ID.'}</li>
                    </ol>
                  </div>

                  {/* Test Telegram Button */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleTestTelegramNotification}
                      disabled={isTestingTelegram}
                      className="btn btn-sm btn-primary bg-blue-600 hover:bg-blue-700 text-white border-blue-500"
                    >
                      {isTestingTelegram ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>{lang === 'vi' ? 'Đang gửi thử nghiệm...' : 'Sending test...'}</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3 h-3" />
                          <span>{lang === 'vi' ? 'Gửi thử tin nhắn Telegram' : 'Test Telegram Message'}</span>
                        </>
                      )}
                    </button>

                    {telegramTestMsg && (
                      <span
                        className={`text-xs font-medium ${telegramTestMsg.type === 'success'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                          }`}
                      >
                        {telegramTestMsg.type === 'success' ? '✓ ' : '✕ '}
                        {telegramTestMsg.text}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* CHANNEL 3: Slack Incoming Webhook */}
            <div className="p-4 rounded-xl border border-[var(--app-border)] space-y-3.5 bg-white dark:bg-slate-900/60">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0">
                    #
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs sm:text-sm font-bold text-inherit truncate block sm:inline">
                      {lang === 'vi' ? '3. Thông báo qua Slack Incoming Webhook' : '3. Slack Incoming Webhook'}
                    </span>
                    <span className="sm:ml-2 text-[10px] text-slate-400 font-normal block sm:inline">
                      ({lang === 'vi' ? 'Gửi vào Channel Slack' : 'Send to Slack Channel'})
                    </span>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
                  <input
                    type="checkbox"
                    checked={form.slack_notify_enabled === 'true'}
                    onChange={(e) => setForm({ ...form, slack_notify_enabled: e.target.checked ? 'true' : 'false' })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {form.slack_notify_enabled === 'true' && (
                <div className="space-y-3 pt-1 border-t border-[var(--app-border)] animate-in fade-in">
                  <div>
                    <label className="block text-xs font-semibold text-inherit mb-1">
                      Slack Webhook URL <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="url"
                      value={form.slack_webhook_url}
                      onChange={(e) => setForm({ ...form, slack_webhook_url: e.target.value })}
                      placeholder="https://hooks.slack.com/services/T.../B.../..."
                      className="w-full h-9 px-3 app-input rounded-lg text-xs font-mono placeholder-slate-400 focus:outline-hidden focus:border-indigo-500"
                    />
                  </div>

                  {/* Quick Guide */}
                  <div className="p-2.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-900/30 text-[11px] text-emerald-900 dark:text-emerald-300 space-y-1">
                    <div className="font-semibold flex items-center gap-1">
                      💡 {lang === 'vi' ? 'Cách tạo Slack Webhook URL trong 1 phút:' : 'How to get Slack Webhook URL:'}
                    </div>
                    <ol className="list-decimal list-inside space-y-0.5 text-[10.5px] opacity-90 pl-1">
                      <li>{lang === 'vi' ? 'Truy cập https://api.slack.com/apps và chọn Create New App (From scratch).' : 'Go to https://api.slack.com/apps and click Create New App.'}</li>
                      <li>{lang === 'vi' ? 'Bật tính năng "Incoming Webhooks" ➔ Bấm "Add New Webhook to Workspace" ➔ Chọn kênh nhận tin và Copy Webhook URL.' : 'Enable "Incoming Webhooks", click "Add New Webhook to Workspace", choose your channel, and copy the URL.'}</li>
                    </ol>
                  </div>

                  {/* Test Slack Button */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleTestSlackNotification}
                      disabled={isTestingSlack}
                      className="btn btn-sm btn-primary bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500"
                    >
                      {isTestingSlack ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>{lang === 'vi' ? 'Đang gửi thử nghiệm...' : 'Sending test...'}</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3 h-3" />
                          <span>{lang === 'vi' ? 'Gửi thử tin nhắn Slack' : 'Test Slack Message'}</span>
                        </>
                      )}
                    </button>

                    {slackTestMsg && (
                      <span
                        className={`text-xs font-medium ${slackTestMsg.type === 'success'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                          }`}
                      >
                        {slackTestMsg.type === 'success' ? '✓ ' : '✕ '}
                        {slackTestMsg.text}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* SECTION 3: GEMINI AI & AUTOMATION */}
        {(activeSection === 'all' || activeSection === 'ai') && (
          <div className="p-4 sm:p-6 rounded-2xl app-card shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 sm:gap-3.5 pb-3 sm:pb-4 border-b border-[var(--app-border)]">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-indigo-50 dark:bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center shadow-xs shrink-0">
                <Key className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-inherit">{t('settings_ai_title')}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('settings_ai_desc')}</p>
              </div>
            </div>

            {/* Gemini API Key */}
            <div>
              <label className="block text-xs font-semibold text-inherit mb-1">
                Google Gemini API Key
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={form.gemini_api_key}
                  onChange={(e) => setForm({ ...form, gemini_api_key: e.target.value })}
                  placeholder={lang === 'vi' ? 'Nhập GEMINI_API_KEY...' : 'Enter GEMINI_API_KEY...'}
                  className="w-full h-9 pl-3 pr-14 app-input rounded-lg text-xs font-mono placeholder-slate-400 focus:outline-hidden focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 btn btn-sm btn-ghost text-xs"
                >
                  {showKey ? (lang === 'vi' ? 'Ẩn' : 'Hide') : (lang === 'vi' ? 'Hiện' : 'Show')}
                </button>
              </div>
            </div>

            {/* OLLAMA LOCAL AI CONFIGURATION */}
            <div className="p-4 rounded-xl app-tag border border-emerald-500/25 bg-emerald-500/5 space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-inherit flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                    <Cpu className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{t('ollama_enable_label')}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md font-mono bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 font-semibold">
                      VPS Local
                    </span>
                  </div>
                  <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {t('ollama_enable_desc')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm({ ...form, ollama_enabled: form.ollama_enabled === 'true' ? 'false' : 'true' })
                  }
                  className={`w-12 h-6 sm:w-14 sm:h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 ${
                    form.ollama_enabled === 'true'
                      ? 'bg-emerald-600 justify-end'
                      : 'bg-slate-300 dark:bg-slate-700 justify-start'
                  }`}
                >
                  <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md"></div>
                </button>
              </div>

              {form.ollama_enabled === 'true' && (
                <div className="pt-2 border-t border-emerald-500/15 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-inherit mb-1">
                        {t('ollama_endpoint_label')}
                      </label>
                      <input
                        type="text"
                        value={form.ollama_endpoint}
                        onChange={(e) => setForm({ ...form, ollama_endpoint: e.target.value })}
                        placeholder="http://127.0.0.1:11434"
                        className="w-full h-9 px-3 app-input rounded-lg text-xs font-mono placeholder-slate-400 focus:outline-hidden focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-inherit mb-1">
                        {t('ollama_model_label')}
                      </label>
                      <input
                        type="text"
                        value={form.ollama_model}
                        onChange={(e) => setForm({ ...form, ollama_model: e.target.value })}
                        placeholder="qwen2.5:3b"
                        className="w-full h-9 px-3 app-input rounded-lg text-xs font-mono placeholder-slate-400 focus:outline-hidden focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-inherit mb-1">
                        {lang === 'vi' ? 'Thời gian chờ tối đa (Timeout)' : 'Timeout (Seconds)'}
                      </label>
                      <select
                        value={form.ollama_timeout_seconds || '180'}
                        onChange={(e) => setForm({ ...form, ollama_timeout_seconds: e.target.value })}
                        className="w-full h-9 px-3 app-input rounded-lg text-xs font-medium focus:outline-hidden focus:border-emerald-500"
                      >
                        <option value="60">60 {lang === 'vi' ? 'giây (Nhanh - VPS nhiều CPU)' : 'seconds (Fast)'}</option>
                        <option value="90">90 {lang === 'vi' ? 'giây (Tiêu chuẩn)' : 'seconds (Standard)'}</option>
                        <option value="120">120 {lang === 'vi' ? 'giây (2 phút)' : 'seconds (2 mins)'}</option>
                        <option value="180">180 {lang === 'vi' ? 'giây (3 phút - Khuyên dùng)' : 'seconds (3 mins - Recommended)'}</option>
                        <option value="240">240 {lang === 'vi' ? 'giây (4 phút)' : 'seconds (4 mins)'}</option>
                        <option value="300">300 {lang === 'vi' ? 'giây (5 phút - VPS 1-2 vCPU)' : 'seconds (5 mins)'}</option>
                        <option value="420">420 {lang === 'vi' ? 'giây (7 phút)' : 'seconds (7 mins)'}</option>
                        <option value="600">600 {lang === 'vi' ? 'giây (10 phút - Chống timeout triệt để)' : 'seconds (10 mins - Anti-timeout)'}</option>
                      </select>
                    </div>

                    <div className="flex flex-col justify-end">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleTestOllama}
                          disabled={isTestingOllama}
                          className="btn btn-sm bg-emerald-600 hover:bg-emerald-700 text-white border-none text-xs gap-1.5 font-medium disabled:opacity-50 h-9"
                        >
                          {isTestingOllama ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>{t('ollama_testing')}</span>
                            </>
                          ) : (
                            <>
                              <Cpu className="w-3.5 h-3.5" />
                              <span>{t('ollama_test_btn')}</span>
                            </>
                          )}
                        </button>

                        {ollamaTestMsg && (
                          <span
                            className={`text-xs font-medium flex items-center gap-1 ${
                              ollamaTestMsg.type === 'success'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {ollamaTestMsg.type === 'success' ? '✓ ' : '✕ '}
                            {ollamaTestMsg.text}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* PHÂN VÙNG CÀI ĐẶT RIÊNG CHO TỪNG TÁC VỤ */}
                  <div className="pt-3 border-t border-emerald-500/20 space-y-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <span>⚙️</span>
                      <span>
                        {lang === 'vi'
                          ? 'Cài đặt Ollama riêng cho từng tác vụ'
                          : 'Task-specific Ollama Settings'}
                      </span>
                    </div>

                    {/* 1. Trích xuất dữ kiện bài báo */}
                    <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/50 border border-emerald-500/15 flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {t('ollama_extract_label')}
                        </span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t('ollama_extract_desc')}
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={form.ollama_extract_enabled !== 'false'}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              ollama_extract_enabled: e.target.checked ? 'true' : 'false',
                            })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-10 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                      </label>
                    </div>

                    {/* 2. Cài đặt riêng cho Tạo bài viết (Facebook Post) */}
                    <div className="p-3.5 rounded-xl bg-white/70 dark:bg-slate-900/50 border border-emerald-500/15 space-y-2.5">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <span>✍️</span>
                          <span>{t('ollama_post_mode_label')}</span>
                        </span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t('ollama_post_mode_desc')}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            {lang === 'vi' ? 'Chế độ tạo bài viết' : 'Post Generation Mode'}
                          </label>
                          <select
                            value={form.ollama_post_mode || 'fallback'}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                ollama_post_mode: e.target.value as any,
                                ollama_role:
                                  e.target.value === 'disabled'
                                    ? 'extract_only'
                                    : 'extract_and_fallback',
                              })
                            }
                            className="w-full h-8 px-2.5 app-input rounded-lg text-xs font-medium focus:outline-hidden focus:border-emerald-500 cursor-pointer"
                          >
                            <option value="fallback">{t('ollama_mode_fallback')}</option>
                            <option value="primary">{t('ollama_mode_primary')}</option>
                            <option value="disabled">{t('ollama_mode_disabled')}</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            {lang === 'vi' ? 'Model riêng cho bài viết (Tùy chọn)' : 'Post Custom Model (Optional)'}
                          </label>
                          <input
                            type="text"
                            value={form.ollama_post_model || ''}
                            onChange={(e) =>
                              setForm({ ...form, ollama_post_model: e.target.value })
                            }
                            placeholder={form.ollama_model ? `${form.ollama_model} (${lang === 'vi' ? 'Mặc định' : 'Default'})` : 'qwen2.5:3b'}
                            className="w-full h-8 px-2.5 app-input rounded-lg text-xs font-mono placeholder-slate-400 focus:outline-hidden focus:border-emerald-500"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 3. Cài đặt riêng cho Tạo video 9:16 (Video Script Generation) */}
                    <div className="p-3.5 rounded-xl bg-white/70 dark:bg-slate-900/50 border border-emerald-500/15 space-y-2.5">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <span>🎬</span>
                          <span>{t('ollama_video_mode_label')}</span>
                        </span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t('ollama_video_mode_desc')}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            {lang === 'vi' ? 'Chế độ tạo kịch bản video' : 'Video Script Mode'}
                          </label>
                          <select
                            value={form.ollama_video_mode || 'fallback'}
                            onChange={(e) =>
                              setForm({ ...form, ollama_video_mode: e.target.value as any })
                            }
                            className="w-full h-8 px-2.5 app-input rounded-lg text-xs font-medium focus:outline-hidden focus:border-emerald-500 cursor-pointer"
                          >
                            <option value="fallback">{t('ollama_mode_fallback')}</option>
                            <option value="primary">{t('ollama_mode_primary')}</option>
                            <option value="disabled">{t('ollama_mode_disabled')}</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            {lang === 'vi' ? 'Model riêng cho video (Tùy chọn)' : 'Video Custom Model (Optional)'}
                          </label>
                          <input
                            type="text"
                            value={form.ollama_video_model || ''}
                            onChange={(e) =>
                              setForm({ ...form, ollama_video_model: e.target.value })
                            }
                            placeholder={form.ollama_model ? `${form.ollama_model} (${lang === 'vi' ? 'Mặc định' : 'Default'})` : 'qwen2.5:3b'}
                            className="w-full h-8 px-2.5 app-input rounded-lg text-xs font-mono placeholder-slate-400 focus:outline-hidden focus:border-emerald-500"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Auto Mode Toggle */}
            <div className="flex items-center justify-between p-3.5 rounded-xl app-tag gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-inherit flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="truncate">{lang === 'vi' ? 'Chế độ Auto-Pilot hoàn toàn' : 'Full Auto-Pilot Mode'}</span>
                </div>
                <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                  {lang === 'vi' ? 'Tự động cào tin và đăng bài ngay mà không cần duyệt tay.' : 'Automatically crawls trends and publishes immediately.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setForm({ ...form, auto_mode: form.auto_mode === 'true' ? 'false' : 'true' })}
                className={`w-12 h-6 sm:w-14 sm:h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 ${form.auto_mode === 'true' ? 'bg-indigo-600 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                  }`}
              >
                <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md"></div>
              </button>
            </div>

            {/* Developer Mode Toggle */}
            <div className="flex items-center justify-between p-3.5 rounded-xl app-tag gap-3 border border-amber-500/20 bg-amber-500/5">
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-inherit flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                  <Terminal className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{lang === 'vi' ? 'Chế độ Developer (Mở trình duyệt)' : 'Developer Mode (Show Browser)'}</span>
                </div>
                <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                  {lang === 'vi'
                    ? 'Mặc định là TẮT (chạy ngầm headless). Khi BẬT, mọi tác vụ Playwright (đăng bài, reels, bình luận, cào tin) sẽ mở cửa sổ trình duyệt (headless = false) để bạn quan sát và gỡ lỗi.'
                    : 'Default is OFF (headless). When ON, all Playwright operations run with visible browser window (headless = false) for debugging.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setForm({ ...form, developer_mode: form.developer_mode === 'true' ? 'false' : 'true' })}
                className={`w-12 h-6 sm:w-14 sm:h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 ${form.developer_mode === 'true' ? 'bg-amber-600 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                  }`}
              >
                <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md"></div>
              </button>
            </div>

            {/* Link Redirect Proxy System Toggle */}
            <div className="flex items-center justify-between p-3.5 rounded-xl app-tag gap-3 border border-indigo-500/20 bg-indigo-500/5">
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-inherit flex items-center gap-1.5 text-indigo-700 dark:text-indigo-400">
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{lang === 'vi' ? 'Hệ thống Chuyển đổi Link Redirect Proxy' : 'Link Redirect Proxy System'}</span>
                </div>
                <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                  {lang === 'vi'
                    ? 'Tự động convert link nguồn trong bình luận về dạng https://financial-news.ezerway.com/go/?to=[target_url]&country=[geo] (trừ các link trùng domain).'
                    : 'Automatically converts comment links to https://financial-news.ezerway.com/go/?to=[target_url]&country=[geo] (except same-domain links).'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setForm({ ...form, redirect_proxy_enabled: form.redirect_proxy_enabled === 'false' ? 'true' : 'false' })}
                className={`w-12 h-6 sm:w-14 sm:h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 ${form.redirect_proxy_enabled !== 'false' ? 'bg-indigo-600 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                  }`}
              >
                <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md"></div>
              </button>
            </div>

            {/* Default Video Template */}
            <div className="p-3.5 rounded-xl app-tag flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="text-xs font-bold text-inherit flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-fuchsia-500 shrink-0" />
                  <span>{lang === 'vi' ? 'Mẫu Video HyperFrames Mặc định' : 'Default HyperFrames Template'}</span>
                </div>
                <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'vi' ? 'Chọn phong cách hiển thị khi tạo video tự động hoặc chọn ngẫu nhiên.' : 'Style used for auto video generation, or random rotation.'}
                </p>
              </div>
              <select
                value={form.video_default_template}
                onChange={(e) => setForm({ ...form, video_default_template: e.target.value })}
                className="app-input h-9 px-3 text-xs font-semibold rounded-lg focus:outline-hidden focus:border-indigo-500 cursor-pointer"
              >
                <option value="random">🎲 {lang === 'vi' ? 'Ngẫu nhiên (Khuyên dùng)' : 'Random Rotation'}</option>
                <option value="modern_dark">🌌 {lang === 'vi' ? 'Hiện đại Tối giản (Modern Dark)' : 'Modern Dark'}</option>
                <option value="bloomberg_terminal">📈 {lang === 'vi' ? 'Wall Street Terminal (Bloomberg Style)' : 'Wall Street Terminal'}</option>
                <option value="editorial_magazine">💎 {lang === 'vi' ? 'Tạp chí Sang trọng (Editorial Luxury)' : 'Editorial Luxury'}</option>
                <option value="neon_cyber">⚡ {lang === 'vi' ? 'Cyberpunk Neon (Crypto & Tech)' : 'Cyberpunk Neon'}</option>
                <option value="crimson_breaking">🚨 {lang === 'vi' ? 'Thời sự & Khẩn cấp (Breaking News)' : 'Breaking News Alert'}</option>
                <option value="emerald_wealth">👑 {lang === 'vi' ? 'Thịnh vượng & Đầu tư (Royal Wealth)' : 'Royal Emerald & Gold'}</option>
                <option value="sunset_gradient">🌅 {lang === 'vi' ? 'TikTok GenZ Sunset (Vibrant Glow)' : 'Sunset Vibrant GenZ'}</option>
                <option value="kinetic_swiss">🗞️ {lang === 'vi' ? 'Kinetic Swiss Editorial (Light Curtain Wipe)' : 'Kinetic Swiss Editorial'}</option>
                <option value="apple_spatial">🫧 {lang === 'vi' ? 'Spatial Glass Bento (3D Bokeh VisionOS)' : 'Spatial Glass Bento'}</option>
                <option value="prism_kinetic">⚡ {lang === 'vi' ? 'Prism Slash Kinetic (Diagonal Shutter)' : 'Prism Slash Kinetic'}</option>
                <option value="neo_brutalist">🎨 {lang === 'vi' ? 'Neo-Brutalist Pop Zine (Card Slam)' : 'Neo-Brutalist Pop Zine'}</option>
                <option value="cinema_noir">🎞️ {lang === 'vi' ? 'Cinema Noir 35mm Film (Gate-Roll)' : 'Cinema Noir 35mm Film'}</option>
                <option value="origami_horizon">🌗 {lang === 'vi' ? 'Liquid Split-Horizon (Iris Curtain)' : 'Liquid Split-Horizon'}</option>
                <option value="liquid_chrome">🫧 {lang === 'vi' ? 'Liquid Glass Aura (Kính lỏng & Cực quang 2026)' : 'Liquid Glass Aura'}</option>
                <option value="viral_social_card">📱 {lang === 'vi' ? 'Viral Social Thread (Tích xanh & Story Bar)' : 'Viral Social Thread'}</option>
                <option value="acid_rave_kinetic">⚡ {lang === 'vi' ? 'Acid Lime Kinetic (Obsidian × Laser Wipe)' : 'Acid Lime Kinetic'}</option>
                <option value="warm_clay_podcast">🎙️ {lang === 'vi' ? 'Warm Editorial Podcast (Giấy kem & Sóng âm)' : 'Warm Editorial Podcast'}</option>
                <option value="matcha_quiet_luxury">🍵 {lang === 'vi' ? 'Matcha Quiet Luxury (Xanh trầm & Đồng xước)' : 'Matcha Quiet Luxury'}</option>
                <option value="retro_y2k_crt">📺 {lang === 'vi' ? 'Retro Y2K CRT Broadcast (VHS & Phosphor)' : 'Retro Y2K CRT Broadcast'}</option>
                <option value="cobalt_morning_brief">☀️ {lang === 'vi' ? 'Cobalt Morning Brief (Bản tin sáng sắc nét)' : 'Cobalt Morning Brief'}</option>
                <option value="paper_collage_scrapbook">📎 {lang === 'vi' ? 'Paper Collage Scrapbook (Cắt dán & Dạ quang)' : 'Paper Collage Scrapbook'}</option>
              </select>
            </div>

            {/* Auto Create & Publish Video After Post */}
            <div className="flex items-center justify-between p-3.5 rounded-xl app-tag gap-3 border border-fuchsia-500/20 bg-fuchsia-500/5">
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-inherit flex items-center gap-1.5 text-fuchsia-700 dark:text-fuchsia-400">
                  <Film className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{lang === 'vi' ? 'Tự động tạo & đăng Video 9:16 sau khi post bài' : 'Auto Create & Post 9:16 Video After Publishing'}</span>
                </div>
                <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                  {lang === 'vi'
                    ? 'Sau khi bài viết xuất bản thành công lên Facebook (qua Auto-Runner hoặc đăng tay), tự động tóm tắt 3-7 ý, render video dọc và đăng lên Facebook Reels, YouTube Shorts, TikTok, Zalo Video.'
                    : 'Automatically generate 3-7 key points video and publish to Facebook Reels, YouTube Shorts, TikTok, Zalo Video after post is published.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setForm({ ...form, auto_video_publish_after_post: form.auto_video_publish_after_post === 'true' ? 'false' : 'true' })}
                className={`w-12 h-6 sm:w-14 sm:h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 ${form.auto_video_publish_after_post === 'true' ? 'bg-fuchsia-600 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                  }`}
              >
                <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md"></div>
              </button>
            </div>

            {/* Video Publishing Targets Sub-Panel (Channels Selection) */}
            <div className={`p-3.5 rounded-xl border transition-all ${form.auto_video_publish_after_post === 'true'
              ? 'bg-slate-50/80 dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-800'
              : 'bg-slate-50/40 dark:bg-slate-900/20 border-slate-200/40 dark:border-slate-800/40 opacity-80'
              }`}>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Layers className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{lang === 'vi' ? 'Kênh xuất bản Video tự động' : 'Video Publishing Target Channels'}</span>
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                  {lang === 'vi' ? 'Chọn các kênh nhận video ngắn' : 'Select channels to receive short video'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* 1. Facebook Reels */}
                <div className="flex items-center justify-between p-2.5 rounded-lg border border-blue-200/60 dark:border-blue-900/40 bg-blue-50/40 dark:bg-blue-950/20">
                  <div className="flex items-center gap-2 min-w-0">
                    <FacebookIcon className="w-4 h-4 fill-blue-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        Facebook Reels
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {fbStatus.loggedIn ? (lang === 'vi' ? '✓ Đã kết nối' : '✓ Connected') : (lang === 'vi' ? '⚠ Chưa kết nối' : '⚠ Disconnected')}
                      </div>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={form.fb_reel_auto_post === 'true'}
                      onChange={(e) => setForm({ ...form, fb_reel_auto_post: e.target.checked ? 'true' : 'false' })}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-blue-600"></div>
                  </label>
                </div>

                {/* 2. YouTube Shorts */}
                <div className="flex items-center justify-between p-2.5 rounded-lg border border-red-200/60 dark:border-red-900/40 bg-red-50/40 dark:bg-red-950/20">
                  <div className="flex items-center gap-2 min-w-0">
                    <YouTubeIcon className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        YouTube Shorts
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {youtubeStatus.loggedIn ? (lang === 'vi' ? '✓ Đã kết nối' : '✓ Connected') : (lang === 'vi' ? '⚠ Chưa kết nối' : '⚠ Disconnected')}
                      </div>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={form.youtube_auto_post === 'true'}
                      onChange={(e) => setForm({ ...form, youtube_auto_post: e.target.checked ? 'true' : 'false' })}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-red-600"></div>
                  </label>
                </div>

                {/* 3. TikTok Video */}
                <div className="flex items-center justify-between p-2.5 rounded-lg border border-rose-200/60 dark:border-rose-900/40 bg-rose-50/40 dark:bg-rose-950/20">
                  <div className="flex items-center gap-2 min-w-0">
                    <TikTokIcon className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        TikTok Video
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {tiktokStatus.loggedIn ? (lang === 'vi' ? '✓ Đã kết nối' : '✓ Connected') : (lang === 'vi' ? '⚠ Chưa kết nối' : '⚠ Disconnected')}
                      </div>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={form.tiktok_auto_post === 'true'}
                      onChange={(e) => setForm({ ...form, tiktok_auto_post: e.target.checked ? 'true' : 'false' })}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-rose-600"></div>
                  </label>
                </div>

                {/* 4. Zalo Video */}
                <div className="flex items-center justify-between p-2.5 rounded-lg border border-sky-200/60 dark:border-sky-900/40 bg-sky-50/40 dark:bg-sky-950/20">
                  <div className="flex items-center gap-2 min-w-0">
                    <ZaloIcon className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        Zalo Video Creator
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {zaloStatus.loggedIn ? (lang === 'vi' ? '✓ Đã kết nối' : '✓ Connected') : (lang === 'vi' ? '⚠ Chưa kết nối' : '⚠ Disconnected')}
                      </div>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={form.zalo_auto_post === 'true'}
                      onChange={(e) => setForm({ ...form, zalo_auto_post: e.target.checked ? 'true' : 'false' })}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-sky-600"></div>
                  </label>
                </div>
              </div>

              {/* Default Original Audio Toggle */}
              <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Volume2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {t('settings_reel_original_audio_label')}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {t('settings_reel_original_audio_desc')}
                    </div>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={form.reel_use_original_audio_default === 'true'}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        reel_use_original_audio_default: e.target.checked ? 'true' : 'false',
                      })
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-emerald-600"></div>
                </label>
              </div>
            </div>

            {/* Workspace Branding (used on video templates & post images) */}
            <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-[var(--app-border)] space-y-2.5">
              <div>
                <div className="text-xs sm:text-sm font-bold text-inherit">
                  {lang === 'vi' ? 'Thương hiệu hiển thị (Video & Ảnh bài viết)' : 'Workspace Brand Identity (Videos & Post Cards)'}
                </div>
                <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'vi'
                    ? 'Tên thương hiệu hiển thị trên 21 mẫu video 9:16 và ảnh thẻ tin tức của workspace hiện tại.'
                    : 'Brand name rendered on all 21 9:16 video templates and news card images for this workspace.'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {lang === 'vi' ? 'Tên thương hiệu' : 'Brand Name'}
                  </label>
                  <input
                    type="text"
                    value={form.brand_name || ''}
                    onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
                    placeholder="Financial News"
                    className="w-full h-9 px-3 app-input rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {lang === 'vi' ? 'Viết tắt (Logo)' : 'Short Code'}
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={form.brand_short || ''}
                    onChange={(e) => setForm({ ...form, brand_short: e.target.value.toUpperCase() })}
                    placeholder="FN"
                    className="w-full h-9 px-3 app-input rounded-lg text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {lang === 'vi' ? 'Tên miền (Domain)' : 'Brand Domain'}
                  </label>
                  <input
                    type="text"
                    value={form.brand_domain || ''}
                    onChange={(e) => setForm({ ...form, brand_domain: e.target.value })}
                    placeholder="financial-news.ezerway.com"
                    className="w-full h-9 px-3 app-input rounded-lg text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Auto Crawl Google Trends (per workspace) */}
            <div className="flex items-start sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-[var(--app-border)]">
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-inherit">
                  {lang === 'vi' ? 'Tự động Crawl Google Trends' : 'Auto Crawl Google Trends'}
                </div>
                <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'vi'
                    ? 'Bật/tắt việc quét xu hướng Google Trends theo chu kỳ cho workspace này. Tắt nếu workspace chỉ dùng Webhook hoặc bản tin Vàng & Xăng.'
                    : 'Enable/disable periodic Google Trends crawling for this workspace. Disable if using only Webhooks or Gold & Oil briefings.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    crawler_enabled: form.crawler_enabled === 'true' ? 'false' : 'true',
                  })
                }
                className={`w-12 h-6 sm:w-14 sm:h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 ${
                  form.crawler_enabled === 'true'
                    ? 'bg-emerald-500 justify-end'
                    : 'bg-slate-300 dark:bg-slate-700 justify-start'
                }`}
              >
                <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md"></div>
              </button>
            </div>

            {/* Daily Morning Oil & Gold Briefing (Post + 9:16 Widget Reel) */}
            <div className="p-3.5 rounded-xl border border-amber-500/25 bg-amber-500/5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                    <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {lang === 'vi'
                        ? 'Bản tin sáng Oil & Gold (Post + Reel Widget 9:16)'
                        : 'Daily Morning Oil & Gold Briefing (Post + 9:16 Widget Reel)'}
                    </span>
                  </div>
                  <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {lang === 'vi'
                      ? 'Vào lần cron trong khung 8h–9h sáng (giờ VN), tự động tạo bài viết tiếng Việt + quay Reel widget 9:16 cho Giá Vàng & Giá Xăng Dầu (mỗi ngày 1 lần, tuân theo Auto-Pilot).'
                      : 'During the 8–9 AM (Vietnam time) cron run, automatically generate Vietnamese Post + 9:16 Widget Reel for Gold & Oil (once daily, follows Auto-Pilot).'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      daily_commodity_enabled: form.daily_commodity_enabled === 'true' ? 'false' : 'true',
                    })
                  }
                  className={`w-12 h-6 sm:w-14 sm:h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 ${
                    form.daily_commodity_enabled === 'true'
                      ? 'bg-amber-500 justify-end'
                      : 'bg-slate-300 dark:bg-slate-700 justify-start'
                  }`}
                >
                  <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md"></div>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {lang === 'vi' ? 'Bắt đầu khung giờ (VN)' : 'Window Start (VN)'}
                  </label>
                  <select
                    value={form.daily_commodity_window_start}
                    onChange={(e) => {
                      const nextStart = parseInt(e.target.value, 10);
                      const curEnd = parseInt(form.daily_commodity_window_end, 10) || 9;
                      setForm({
                        ...form,
                        daily_commodity_window_start: String(nextStart),
                        daily_commodity_window_end: String(curEnd <= nextStart ? Math.min(nextStart + 1, 24) : curEnd),
                      });
                    }}
                    className="app-input w-full h-9 px-2.5 text-xs font-semibold rounded-lg"
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={String(h)}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {lang === 'vi' ? 'Kết thúc khung giờ (VN)' : 'Window End (VN)'}
                  </label>
                  <select
                    value={form.daily_commodity_window_end}
                    onChange={(e) => setForm({ ...form, daily_commodity_window_end: e.target.value })}
                    className="app-input w-full h-9 px-2.5 text-xs font-semibold rounded-lg"
                  >
                    {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => (
                      <option key={h} value={String(h)}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    {lang === 'vi' ? 'Thời lượng Reel Widget' : 'Widget Reel Duration'}
                  </label>
                  <select
                    value={form.daily_commodity_widget_duration}
                    onChange={(e) => setForm({ ...form, daily_commodity_widget_duration: e.target.value })}
                    className="app-input w-full h-9 px-2.5 text-xs font-semibold rounded-lg"
                  >
                    <option value="15">15s</option>
                    <option value="21">21s ({lang === 'vi' ? 'Khuyên dùng' : 'Recommended'})</option>
                    <option value="30">30s</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['gold', 'oil', 'gas'] as const).map((item) => {
                    const selected = parseDailyCommodityItems().includes(item);
                    const lastRun = settings[`daily_commodity_last_run_${item}`];
                    const label =
                      item === 'gold'
                        ? '🪙 Gold (Giá Vàng)'
                        : item === 'oil'
                          ? '⛽ Oil (Xăng Dầu)'
                          : '🔥 Gas';
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleDailyCommodityItem(item)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1.5 ${
                          selected
                            ? 'bg-amber-500/15 border-amber-500/50 text-amber-800 dark:text-amber-300'
                            : 'bg-slate-100/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        <span>{label}</span>
                        {lastRun && (
                          <span className="text-[9px] opacity-75 font-mono">({lastRun})</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={isRunningDailyCommodity}
                  onClick={() => handleRunDailyCommodityNow(false)}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50 flex items-center gap-1.5 transition-colors"
                >
                  {isRunningDailyCommodity ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{lang === 'vi' ? 'Chạy thử tạo Draft ngay' : 'Run Draft Now'}</span>
                </button>
              </div>

              {dailyCommodityMsg && (
                <div
                  className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${
                    dailyCommodityMsg.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {dailyCommodityMsg.text}
                </div>
              )}
            </div>

            {/* Facebook Post Auto Image (Infographic & News Card) */}
            <div className="p-3.5 rounded-xl border border-indigo-500/20 bg-indigo-500/5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300">
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {lang === 'vi'
                        ? 'Tự động tạo ảnh đính kèm Facebook Post (Infographic & News Card)'
                        : 'Auto-Generate Facebook Post Images (Infographic & News Card)'}
                    </span>
                  </div>
                  <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {lang === 'vi'
                      ? 'Oil & Gold tự render ảnh Infographic bảng giá; Google Trends tự render News Card thương hiệu Financial News (an toàn bản quyền). Nếu upload ảnh lên Facebook gặp lỗi, hệ thống tự động fallback đăng text-only.'
                      : 'Oil & Gold auto-render price Infographics; Google Trends auto-render branded Financial News Cards. Automatically falls back to text-only if image upload fails.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      fb_post_auto_image: form.fb_post_auto_image === 'true' ? 'false' : 'true',
                    })
                  }
                  className={`w-12 h-6 sm:w-14 sm:h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 ${
                    form.fb_post_auto_image === 'true'
                      ? 'bg-indigo-600 justify-end'
                      : 'bg-slate-300 dark:bg-slate-700 justify-start'
                  }`}
                >
                  <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white shadow-md"></div>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {lang === 'vi' ? 'Tỷ lệ ảnh tự động tạo:' : 'Auto-generated image aspect ratio:'}
                </span>
                <select
                  value={form.fb_post_image_aspect}
                  onChange={(e) => setForm({ ...form, fb_post_image_aspect: e.target.value })}
                  className="app-input h-9 px-3 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <option value="4:5">4:5 (1080×1350 — {lang === 'vi' ? 'Tối ưu Facebook Feed' : 'Best for FB Feed'})</option>
                  <option value="1:1">1:1 (1080×1080 — {lang === 'vi' ? 'Ảnh vuông chuẩn' : 'Square'})</option>
                </select>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {lang === 'vi' ? 'Theme giao diện ảnh Card mặc định:' : 'Default Card style theme:'}
                </span>
                <select
                  value={form.fb_post_image_theme}
                  onChange={(e) => setForm({ ...form, fb_post_image_theme: e.target.value })}
                  className="app-input h-9 px-3 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <option value="random">
                    {lang === 'vi' ? '🎲 Ngẫu nhiên luân phiên (Khuyên dùng)' : '🎲 Random Rotation (Recommended)'}
                  </option>
                  {POST_IMAGE_THEMES.map((themeItem) => (
                    <option key={themeItem.id} value={themeItem.id}>
                      {lang === 'vi' ? themeItem.labelVi : themeItem.labelEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Posts Per Automation Cycle */}
            <div className="p-3.5 rounded-xl app-tag flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="text-xs font-bold text-inherit flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>{lang === 'vi' ? 'Số bài đăng mỗi chu kỳ' : 'Posts Per Cycle'}</span>
                </div>
                <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'vi' ? 'Nghỉ 25s giữa các bài để bảo vệ tài khoản.' : 'Pauses 25s between posts to prevent spam.'}
                </p>
              </div>
              <select
                value={form.posts_per_cycle}
                onChange={(e) => setForm({ ...form, posts_per_cycle: e.target.value })}
                className="app-input h-9 px-3 text-xs font-semibold rounded-lg focus:outline-hidden focus:border-indigo-500 cursor-pointer"
              >
                <option value="1">1 {lang === 'vi' ? 'bài / lần' : 'post / run'}</option>
                <option value="2">2 {lang === 'vi' ? 'bài / lần' : 'posts / run'}</option>
                <option value="3">3 {lang === 'vi' ? 'bài / lần' : 'posts / run'}</option>
                <option value="4">4 {lang === 'vi' ? 'bài / lần' : 'posts / run'}</option>
                <option value="5">5 {lang === 'vi' ? 'bài / lần' : 'posts / run'}</option>
              </select>
            </div>

            {/* Tone & Region */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
              <div>
                <label className="block text-xs font-semibold text-inherit mb-1">
                  {lang === 'vi' ? 'Phong cách viết bài AI' : 'AI Writing Tone'}
                </label>
                <select
                  value={form.post_tone}
                  onChange={(e) => setForm({ ...form, post_tone: e.target.value })}
                  className="w-full h-9 px-3 app-input rounded-lg text-xs focus:outline-hidden focus:border-indigo-500 cursor-pointer"
                >
                  <option value="finance_news">{lang === 'vi' ? 'Phân tích Tài chính Chuyên sâu' : 'Deep Financial Analysis'}</option>
                  <option value="breaking_news">{lang === 'vi' ? 'Tin Nhanh Nóng Hổi (Breaking)' : 'Breaking News'}</option>
                  <option value="viral_engaging">{lang === 'vi' ? 'Tương tác Thảo luận Sôi nổi' : 'Viral Community Engaging'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-inherit mb-1">
                  {lang === 'vi' ? 'Khu vực Trends mặc định' : 'Default Trends Geo'}
                </label>
                <select
                  value={form.target_geo}
                  onChange={(e) => setForm({ ...form, target_geo: e.target.value })}
                  className="w-full h-9 px-3 app-input rounded-lg text-xs focus:outline-hidden focus:border-indigo-500 cursor-pointer"
                >
                  <option value="VN">🇻🇳 {lang === 'vi' ? 'Việt Nam (VN)' : 'Vietnam (VN)'}</option>
                  <option value="US">🇺🇸 {lang === 'vi' ? 'Hoa Kỳ (US)' : 'United States (US)'}</option>
                  <option value="SG">🇸🇬 Singapore (SG)</option>
                  <option value="GB">🇬🇧 {lang === 'vi' ? 'Vương quốc Anh (GB)' : 'United Kingdom (GB)'}</option>
                  <option value="JP">🇯🇵 {lang === 'vi' ? 'Nhật Bản (JP)' : 'Japan (JP)'}</option>
                  <option value="IN">🇮🇳 {lang === 'vi' ? 'Ấn Độ (IN)' : 'India (IN)'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-inherit mb-1">
                  {lang === 'vi' ? 'Danh mục Google Trends (category)' : 'Google Trends Category'}
                </label>
                <select
                  value={form.crawler_category || '3'}
                  onChange={(e) => setForm({ ...form, crawler_category: e.target.value })}
                  className="w-full h-9 px-3 app-input rounded-lg text-xs focus:outline-hidden focus:border-indigo-500 cursor-pointer"
                >
                  <option value="3">💼 {lang === 'vi' ? 'Kinh doanh & Tài chính (category=3)' : 'Business & Finance (category=3)'}</option>
                  <option value="all">🌐 {lang === 'vi' ? 'Tất cả danh mục (All)' : 'All Categories'}</option>
                  <option value="18">💻 {lang === 'vi' ? 'Công nghệ (category=18)' : 'Technology (category=18)'}</option>
                  <option value="1">🚗 {lang === 'vi' ? 'Xe cộ & Giao thông (category=1)' : 'Autos & Vehicles (category=1)'}</option>
                  <option value="16">🏛️ {lang === 'vi' ? 'Chính trị & Pháp luật (category=16)' : 'Law & Government (category=16)'}</option>
                  <option value="14">🔬 {lang === 'vi' ? 'Khoa học (category=14)' : 'Science (category=14)'}</option>
                  <option value="7">🩺 {lang === 'vi' ? 'Sức khỏe (category=7)' : 'Health (category=7)'}</option>
                  <option value="4">🎬 {lang === 'vi' ? 'Giải trí (category=4)' : 'Entertainment (category=4)'}</option>
                  <option value="17">⚽ {lang === 'vi' ? 'Thể thao (category=17)' : 'Sports (category=17)'}</option>
                </select>
              </div>
            </div>

            {/* Multi-region Language Mode */}
            <div className="p-3 rounded-lg bg-[var(--app-bg-input)] border border-[var(--app-border)] space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-inherit">
                    {lang === 'vi' ? 'Đa ngôn ngữ bản địa theo khu vực (Multi-Region Native Language)' : 'Multi-Region Native Language'}
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {lang === 'vi'
                      ? 'BẬT: Viết tiếng Anh cho US, GB, SG; tiếng Nhật cho JP; tiếng Việt cho VN. TẮT: Tất cả bài viết và video dùng tiếng Việt.'
                      : 'ON: Write English for US/GB/SG, Japanese for JP, Vietnamese for VN. OFF: All generated in Vietnamese.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      multi_geo_native_lang: form.multi_geo_native_lang === 'true' ? 'false' : 'true',
                    })
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none ${
                    form.multi_geo_native_lang === 'true' ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition duration-200 ease-in-out mt-0.75 ml-0.75 ${
                      form.multi_geo_native_lang === 'true' ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Active Geos for Auto Runner */}
              <div className="pt-2 border-t border-[var(--app-border)]">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                  {lang === 'vi' ? 'Các khu vực cào tự động theo chu kỳ (Auto Crawl Regions):' : 'Auto Crawl Regions:'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'VN', label: '🇻🇳 VN' },
                    { id: 'US', label: '🇺🇸 US' },
                    { id: 'SG', label: '🇸🇬 SG' },
                    { id: 'GB', label: '🇬🇧 GB' },
                    { id: 'JP', label: '🇯🇵 JP' },
                    { id: 'IN', label: '🇮🇳 IN' },
                  ].map((g) => {
                    let currentList: string[] = [];
                    try {
                      currentList = JSON.parse(form.active_geos || '[]');
                    } catch {
                      currentList = ['VN', 'US', 'SG', 'GB', 'JP'];
                    }
                    const isChecked = currentList.includes(g.id);

                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          const nextList = isChecked
                            ? currentList.filter((x) => x !== g.id)
                            : [...currentList, g.id];
                          setForm({
                            ...form,
                            active_geos: JSON.stringify(nextList.length > 0 ? nextList : [g.id]),
                          });
                        }}
                        className={`text-xs px-2.5 py-1 rounded-md font-semibold border transition-all ${
                          isChecked
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700'
                            : 'bg-transparent text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                        }`}
                      >
                        {g.label} {isChecked ? '✓' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Keywords */}
            <div>
              <label className="block text-xs font-semibold text-inherit mb-1">
                {lang === 'vi' ? 'Từ khóa lọc xu hướng' : 'Filter Keywords'}
              </label>
              <input
                type="text"
                value={form.filter_keywords}
                onChange={(e) => setForm({ ...form, filter_keywords: e.target.value })}
                className="w-full h-9 px-3 app-input rounded-lg text-xs placeholder-slate-400 focus:outline-hidden focus:border-indigo-500"
              />
            </div>
          </div>
        )}

        {/* SECTION: INBOUND WEBHOOK (AUTO CREATE POSTS FROM EXTERNAL TOOLS) */}
        {(activeSection === 'all' || activeSection === 'webhook') && (() => {
          const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.com';
          const webhookUrl = `${origin}/api/webhooks/posts?profileId=${encodeURIComponent(activeProfileId)}`;
          const sampleSecret = form.webhook_secret || 'YOUR_WEBHOOK_SECRET';
          const curlSnippet = `curl -X POST "${webhookUrl}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer ${sampleSecret}" \\\n  -H "X-Profile-Id: ${activeProfileId}" \\\n  -d '{"mode":"direct","title":"Tin nóng thị trường","content":"Nội dung bài viết...","image_urls":["https://example.com/photo.jpg"],"source_urls":["https://vnexpress.net"],"geo":"VN","action":"draft"}'`;

          const copyWebhookText = (key: string, text: string) => {
            if (typeof navigator !== 'undefined' && navigator.clipboard) {
              navigator.clipboard.writeText(text).catch(() => {});
              setWebhookCopied(key);
              setTimeout(() => setWebhookCopied(null), 1800);
            }
          };

          const generateSecret = () => {
            const bytes = new Uint8Array(24);
            if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
              crypto.getRandomValues(bytes);
            } else {
              for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
            }
            const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
            setForm((prev) => ({ ...prev, webhook_secret: `whsec_${hex}` }));
          };

          const handleTestWebhook = async () => {
            setWebhookTestMsg(null);
            if (form.webhook_enabled !== 'true' || !form.webhook_secret) {
              setWebhookTestMsg({
                type: 'error',
                text: lang === 'vi'
                  ? 'Hãy bật Webhook, tạo Secret và bấm "Lưu tất cả cấu hình" trước khi test.'
                  : 'Please enable Webhook, generate a Secret, and click "Save Settings" before testing.',
              });
              return;
            }
            setIsTestingWebhook(true);
            try {
              const res = await fetch(`/api/webhooks/posts?profileId=${encodeURIComponent(activeProfileId)}`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${form.webhook_secret}`,
                  'X-Profile-Id': activeProfileId,
                },
                body: JSON.stringify({
                  mode: 'direct',
                  title: lang === 'vi' ? '[Test Webhook] Bài viết thử nghiệm' : '[Test Webhook] Sample Post',
                  content: lang === 'vi'
                    ? 'Đây là bài viết nháp được tạo tự động từ nút Test Inbound Webhook trong Cài đặt.'
                    : 'This is a draft post created automatically from the Inbound Webhook test button in Settings.',
                  geo: form.target_geo || 'VN',
                  action: 'draft',
                  auto_generate_image: false,
                }),
              });
              const data = await res.json();
              if (!res.ok || !data.success) {
                setWebhookTestMsg({
                  type: 'error',
                  text: data.error || (lang === 'vi' ? 'Gửi thử thất bại (hãy đảm bảo đã Lưu cấu hình).' : 'Webhook test failed (make sure you saved settings first).'),
                });
              } else {
                setWebhookTestMsg({
                  type: 'success',
                  text: lang === 'vi'
                    ? `Thành công! Đã tạo bài nháp [${data.post?.id}] — kiểm tra trong tab Bài viết.`
                    : `Success! Created draft post [${data.post?.id}] — check the Posts tab.`,
                });
              }
            } catch (err: any) {
              setWebhookTestMsg({ type: 'error', text: err?.message || 'Network error' });
            } finally {
              setIsTestingWebhook(false);
            }
          };

          return (
            <div className="app-card p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-app-border">
                <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-cyan-50 dark:bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-500/30 flex items-center justify-center shadow-xs shrink-0">
                    <Webhook className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {lang === 'vi' ? 'Inbound Webhook (Tạo bài viết từ bên ngoài)' : 'Inbound Webhook (External Post Creation)'}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'vi'
                        ? 'Nhận POST JSON từ n8n, Make, Zapier, Telegram Bot để tự tạo bài (direct hoặc AI), lên lịch hoặc đăng ngay.'
                        : 'Receive POST JSON from n8n, Make, Zapier, or bots to create posts (direct or AI), schedule, or publish.'}
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center gap-2.5 cursor-pointer shrink-0 select-none">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {form.webhook_enabled === 'true' ? (lang === 'vi' ? 'Đang bật' : 'Enabled') : (lang === 'vi' ? 'Đang tắt' : 'Disabled')}
                  </span>
                  <div className="relative inline-flex items-center">
                    <input
                      type="checkbox"
                      checked={form.webhook_enabled === 'true'}
                      onChange={(e) => setForm({ ...form, webhook_enabled: e.target.checked ? 'true' : 'false' })}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-cyan-500"></div>
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-inherit mb-1">
                    {lang === 'vi' ? 'Endpoint URL (POST — kèm profileId)' : 'Endpoint URL (POST — with profileId)'}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={webhookUrl}
                      className="w-full min-w-0 h-9 px-2.5 app-input rounded-lg text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => copyWebhookText('url', webhookUrl)}
                      className="btn btn-sm btn-secondary h-9 px-2.5 shrink-0 cursor-pointer"
                      title={lang === 'vi' ? 'Sao chép URL' : 'Copy URL'}
                    >
                      {webhookCopied === 'url' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-inherit mb-1">
                    {lang === 'vi' ? 'Workspace ID (query ?profileId= hoặc header X-Profile-Id)' : 'Workspace ID (?profileId= query or X-Profile-Id header)'}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={activeProfileId}
                      className="w-full min-w-0 h-9 px-2.5 app-input rounded-lg text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => copyWebhookText('profileId', activeProfileId)}
                      className="btn btn-sm btn-secondary h-9 px-2.5 shrink-0 cursor-pointer"
                      title={lang === 'vi' ? 'Sao chép Workspace ID' : 'Copy Workspace ID'}
                    >
                      {webhookCopied === 'profileId' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-inherit mb-1">
                    {lang === 'vi' ? 'Hành động mặc định (khi không gửi action)' : 'Default Action (when omitted)'}
                  </label>
                  <select
                    value={form.webhook_default_action || 'draft'}
                    onChange={(e) => setForm({ ...form, webhook_default_action: e.target.value })}
                    className="w-full h-9 px-3 app-input rounded-lg text-xs cursor-pointer"
                  >
                    <option value="draft">{lang === 'vi' ? '📝 Lưu bản nháp (draft)' : '📝 Save as Draft (draft)'}</option>
                    <option value="publish">{lang === 'vi' ? '🚀 Đưa vào hàng đợi đăng ngay (publish)' : '🚀 Queue Publish Immediately (publish)'}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-inherit mb-1">
                  {lang === 'vi' ? 'Webhook Secret (Bearer / X-Webhook-Secret / HMAC-SHA256)' : 'Webhook Secret (Bearer / X-Webhook-Secret / HMAC-SHA256)'}
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="relative flex-1 min-w-[200px]">
                    <input
                      type={showWebhookSecret ? 'text' : 'password'}
                      value={form.webhook_secret || ''}
                      onChange={(e) => setForm({ ...form, webhook_secret: e.target.value })}
                      placeholder="whsec_..."
                      className="w-full h-9 pl-3 pr-9 app-input rounded-lg text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowWebhookSecret((s) => !s)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                      title={showWebhookSecret ? (lang === 'vi' ? 'Ẩn secret' : 'Hide secret') : (lang === 'vi' ? 'Hiện secret' : 'Show secret')}
                    >
                      {showWebhookSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={generateSecret}
                    className="btn btn-sm btn-secondary h-9 px-3 text-xs shrink-0 cursor-pointer"
                  >
                    <Key className="w-3.5 h-3.5 text-cyan-500" />
                    <span>{lang === 'vi' ? 'Tạo Secret' : 'Generate'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyWebhookText('secret', form.webhook_secret || '')}
                    disabled={!form.webhook_secret}
                    className="btn btn-sm btn-secondary h-9 px-2.5 shrink-0 cursor-pointer"
                    title={lang === 'vi' ? 'Sao chép Secret' : 'Copy Secret'}
                  >
                    {webhookCopied === 'secret' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'vi' ? 'Ví dụ cURL (hỗ trợ mode: "direct" | "ai", action: "draft" | "schedule" | "publish", external_id)' : 'cURL Example (supports mode: "direct" | "ai", action: "draft" | "schedule" | "publish", external_id)'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyWebhookText('curl', curlSnippet)}
                      className="btn btn-sm btn-ghost text-[11px] h-7 px-2 cursor-pointer"
                    >
                      {webhookCopied === 'curl' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{lang === 'vi' ? 'Copy cURL' : 'Copy cURL'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleTestWebhook}
                      disabled={isTestingWebhook}
                      className="btn btn-sm btn-secondary text-[11px] h-7 px-2.5 cursor-pointer"
                    >
                      {isTestingWebhook ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3 text-cyan-500" />}
                      <span>{lang === 'vi' ? 'Gửi thử' : 'Test Webhook'}</span>
                    </button>
                  </div>
                </div>
                <pre className="p-2.5 rounded-lg bg-slate-950 text-slate-200 text-[11px] font-mono overflow-x-auto leading-relaxed border border-slate-800">
                  {curlSnippet}
                </pre>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  🖼️ {lang === 'vi'
                    ? 'Hỗ trợ 3 cách gửi ảnh (tối đa 4 ảnh, ≤ 10MB/ảnh): link ảnh (image_url / image_urls), base64 (image_base64 / images_base64), hoặc upload file trực tiếp bằng multipart/form-data (-F "images=@photo.jpg").'
                    : 'Supports 3 image input modes (max 4 images, ≤ 10MB each): URLs (image_url / image_urls), base64 (image_base64 / images_base64), or direct file upload via multipart/form-data (-F "images=@photo.jpg").'}
                </p>
                {webhookTestMsg && (
                  <div
                    className={`p-2.5 rounded-lg text-xs border ${
                      webhookTestMsg.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {webhookTestMsg.text}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

      </form>

      {/* Floating Save Button (bottom-right) */}
      {(activeSection === 'all' || activeSection === 'social' || activeSection === 'notifications' || activeSection === 'ai' || activeSection === 'webhook') && (
        <div className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:right-6 md:bottom-6 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSubmit()}
            disabled={isSaving}
            className="btn btn-md md:btn-lg btn-primary shadow-xl shadow-indigo-500/25 rounded-full px-4 md:px-5 flex items-center gap-2"
          >
            {isSaved ? <Check className="w-4 h-4 text-emerald-300" /> : <Save className="w-4 h-4" />}
            <span>
              {isSaved
                ? (lang === 'vi' ? 'Đã lưu cấu hình!' : 'Settings saved!')
                : isSaving
                  ? (lang === 'vi' ? 'Đang lưu...' : 'Saving...')
                  : (lang === 'vi' ? 'Lưu tất cả cấu hình' : 'Save Settings')}
            </span>
          </button>
        </div>
      )}

      {/* SECTION: STORAGE CLEANUP (SCREENSHOTS & VIDEOS) */}
      {(activeSection === 'all' || activeSection === 'storage') && (
        <div className="app-card p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 sm:pb-4 border-b border-app-border">
            <div className="flex items-center gap-2.5 sm:gap-3.5">
              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-amber-50 dark:bg-amber-600/15 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center shadow-xs shrink-0">
                <Trash2 className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{lang === 'vi' ? 'Dọn dẹp bộ nhớ (Screenshot & Video)' : 'Storage Cleanup (Screenshots & Videos)'}</span>
                  {storageStats && (
                    <span className="app-tag text-[10px] font-bold px-2 py-0.5 rounded-md text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20">
                      {storageStats.totalFormatted}
                    </span>
                  )}
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium">
                  {lang === 'vi'
                    ? 'Xóa toàn bộ ảnh đối soát bài đăng và video quay màn hình Playwright để giải phóng dung lượng ổ cứng (VPS).'
                    : 'Delete all post screenshots and Playwright videos to free up disk space on the server.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={fetchStorageStats}
              disabled={isLoadingStorage}
              className="btn btn-sm btn-ghost text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 self-start sm:self-auto cursor-pointer"
              title={lang === 'vi' ? 'Làm mới dung lượng' : 'Refresh storage stats'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStorage ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{lang === 'vi' ? 'Kiểm tra' : 'Check'}</span>
            </button>
          </div>

          {/* Stats Cards - Nhóm 1: Dữ liệu nội dung (Database) */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              {lang === 'vi' ? 'Dữ liệu nội dung (Database)' : 'Content Database'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {/* Card 1: Trends Count */}
              <div className="app-subcard p-3 rounded-xl flex items-center justify-between gap-3 border border-[var(--app-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white text-xs truncate">
                      {lang === 'vi' ? 'Từ khóa xu hướng' : 'Trending Topics'}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {lang === 'vi' ? 'bảng trends' : 'trends table'}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-sm text-slate-800 dark:text-slate-200">
                    {storageStats?.trendsCount ?? 0}
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">
                    {lang === 'vi' ? 'xu hướng' : 'trends'}
                  </div>
                </div>
              </div>

              {/* Card 2: Posts Count */}
              <div className="app-subcard p-3 rounded-xl flex items-center justify-between gap-3 border border-[var(--app-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-500 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white text-xs truncate">
                      {lang === 'vi' ? 'Bài viết Fanpage' : 'Social Posts'}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {lang === 'vi' ? 'bảng posts' : 'posts table'}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-sm text-slate-800 dark:text-slate-200">
                    {storageStats?.postsCount ?? 0}
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">
                    {lang === 'vi' ? 'bài viết' : 'posts'}
                  </div>
                </div>
              </div>

              {/* Card 3: Reels Count */}
              <div className="app-subcard p-3 rounded-xl flex items-center justify-between gap-3 border border-[var(--app-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-500 flex items-center justify-center shrink-0">
                    <Film className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white text-xs truncate">
                      {lang === 'vi' ? 'Video ngắn (Reels)' : 'Shorts & Reels'}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {lang === 'vi' ? 'bảng reels' : 'reels table'}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-sm text-slate-800 dark:text-slate-200">
                    {storageStats?.reelsCount ?? 0}
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">
                    {lang === 'vi' ? 'video' : 'reels'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Stats Cards - Nhóm 2: Dung lượng tệp đĩa cứng (Storage Files) */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              {lang === 'vi' ? 'Tệp tin lưu trữ (Storage Disk)' : 'Disk Storage'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {/* Card 4: Screenshots */}
              <div className="app-subcard p-3 rounded-xl flex items-center justify-between gap-3 border border-[var(--app-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-500 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white text-xs truncate">
                      {lang === 'vi' ? 'Ảnh chụp màn hình (Screenshots)' : 'Screenshots'}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      storage/screenshots
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-xs text-slate-800 dark:text-slate-200">
                    {storageStats?.screenshots.count ?? 0} {lang === 'vi' ? 'file' : 'files'}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    {storageStats?.screenshots.sizeFormatted ?? '0 B'}
                  </div>
                </div>
              </div>

              {/* Card 5: Videos */}
              <div className="app-subcard p-3 rounded-xl flex items-center justify-between gap-3 border border-[var(--app-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-500 flex items-center justify-center shrink-0">
                    <Video className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white text-xs truncate">
                      {lang === 'vi' ? 'Video Render & Playwright' : 'Rendered & Playwright Videos'}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      storage/videos
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-xs text-slate-800 dark:text-slate-200">
                    {storageStats?.videos.count ?? 0} {lang === 'vi' ? 'file' : 'files'}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    {storageStats?.videos.sizeFormatted ?? '0 B'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Notification Messages */}
          {storageMsg && (
            <div
              className={`p-3 rounded-xl text-xs flex items-center gap-2 ${storageMsg.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                }`}
            >
              <span>{storageMsg.type === 'success' ? '✓' : '⚠️'}</span>
              <span>{storageMsg.text}</span>
            </div>
          )}

          {/* Action Blocks */}
          <div className="pt-2 space-y-3">
            <p className="text-[11px] text-slate-400">
              💡 {lang === 'vi'
                ? 'Hệ thống tự động kiểm tra và dọn dẹp các Trend, Post & Reel cũ (> 1 ngày) cùng toàn bộ video và hình ảnh liên quan định kỳ mỗi 1 giờ và sau mỗi chu kỳ tự động. Bạn cũng có thể bấm xóa dữ liệu hoặc dọn dẹp dung lượng đĩa bên dưới.'
                : 'The system automatically cleans up trends, posts & reels older than 1 day (along with all associated videos & images) every hour and after each automation cycle. You can also manually delete data or clear disk storage below.'}
            </p>

            {/* Khối 1: Xóa dữ liệu nội dung (Database) */}
            <div className="p-3 rounded-xl bg-slate-50/50 dark:bg-slate-900/30 border border-slate-200/70 dark:border-slate-800/70 space-y-2">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <span>🗄️</span>
                <span>{lang === 'vi' ? 'Dữ liệu Database (Nội dung & Bản tin):' : 'Database Content:'}</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {/* Nút Xóa Xu hướng */}
                {showConfirmDeleteTrends ? (
                  <div className="inline-flex items-center gap-1.5 p-1 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-lg animate-in fade-in">
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 px-1.5">
                      {lang === 'vi' ? 'Xác nhận xóa hết xu hướng?' : 'Delete all trends?'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowConfirmDeleteTrends(false)}
                      disabled={isDeletingTrends}
                      className="btn btn-xs btn-ghost text-xs cursor-pointer"
                    >
                      {lang === 'vi' ? 'Hủy' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteAllTrends}
                      disabled={isDeletingTrends}
                      className="btn btn-xs bg-rose-600 hover:bg-rose-700 text-white border-rose-500 font-semibold cursor-pointer inline-flex items-center gap-1"
                    >
                      {isDeletingTrends ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                      <span>{lang === 'vi' ? 'Xóa xu hướng' : 'Confirm'}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowConfirmDeleteTrends(true)}
                    disabled={(storageStats?.trendsCount ?? 0) === 0 || isDeletingTrends}
                    className="btn btn-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800/80 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                    title={lang === 'vi' ? 'Xóa toàn bộ các từ khóa xu hướng trong hệ thống' : 'Delete all trends from the system'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'vi' ? 'Xóa xu hướng' : 'Delete Trends'}
                      {storageStats?.trendsCount !== undefined ? ` (${storageStats.trendsCount})` : ''}
                    </span>
                  </button>
                )}

                {/* Nút Xóa bài viết */}
                {showConfirmDeletePosts ? (
                  <div className="inline-flex items-center gap-1.5 p-1 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-lg animate-in fade-in">
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 px-1.5">
                      {lang === 'vi' ? 'Xác nhận xóa hết bài viết?' : 'Delete all posts?'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowConfirmDeletePosts(false)}
                      disabled={isDeletingPosts}
                      className="btn btn-xs btn-ghost text-xs cursor-pointer"
                    >
                      {lang === 'vi' ? 'Hủy' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteAllPosts}
                      disabled={isDeletingPosts}
                      className="btn btn-xs bg-rose-600 hover:bg-rose-700 text-white border-rose-500 font-semibold cursor-pointer inline-flex items-center gap-1"
                    >
                      {isDeletingPosts ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                      <span>{lang === 'vi' ? 'Xóa bài viết' : 'Confirm'}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowConfirmDeletePosts(true)}
                    disabled={(storageStats?.postsCount ?? 0) === 0 || isDeletingPosts}
                    className="btn btn-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800/80 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                    title={lang === 'vi' ? 'Xóa toàn bộ các bài viết trong hệ thống' : 'Delete all posts from the system'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'vi' ? 'Xóa bài viết' : 'Delete Posts'}
                      {storageStats?.postsCount !== undefined ? ` (${storageStats.postsCount})` : ''}
                    </span>
                  </button>
                )}

                {/* Nút Xóa Reels */}
                {showConfirmDeleteReels ? (
                  <div className="inline-flex items-center gap-1.5 p-1 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-lg animate-in fade-in">
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 px-1.5">
                      {lang === 'vi' ? 'Xác nhận xóa hết Reels?' : 'Delete all reels?'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowConfirmDeleteReels(false)}
                      disabled={isDeletingReels}
                      className="btn btn-xs btn-ghost text-xs cursor-pointer"
                    >
                      {lang === 'vi' ? 'Hủy' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteAllReels}
                      disabled={isDeletingReels}
                      className="btn btn-xs bg-rose-600 hover:bg-rose-700 text-white border-rose-500 font-semibold cursor-pointer inline-flex items-center gap-1"
                    >
                      {isDeletingReels ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                      <span>{lang === 'vi' ? 'Xóa Reels' : 'Confirm'}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowConfirmDeleteReels(true)}
                    disabled={(storageStats?.reelsCount ?? 0) === 0 || isDeletingReels}
                    className="btn btn-md bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900/60 border border-purple-200 dark:border-purple-800/80 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                    title={lang === 'vi' ? 'Xóa toàn bộ các video ngắn (Reels) trong hệ thống' : 'Delete all reels from the system'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'vi' ? 'Xóa Reel' : 'Delete Reels'}
                      {storageStats?.reelsCount !== undefined ? ` (${storageStats.reelsCount})` : ''}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Khối 2: Giải phóng dung lượng đĩa cứng (Disk Storage) */}
            <div className="p-3 rounded-xl bg-slate-50/50 dark:bg-slate-900/30 border border-slate-200/70 dark:border-slate-800/70 space-y-2">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <span>💾</span>
                <span>{lang === 'vi' ? 'Dung lượng ổ cứng VPS (Tệp tạm & Media):' : 'Disk Storage (Temp & Media Files):'}</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {/* Nút Dọn Trend, Post & Reel cũ (> 1 ngày) */}
                <button
                  type="button"
                  onClick={handleCleanOldReels}
                  disabled={isCleaningStorage}
                  className="btn btn-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800/80 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  title={lang === 'vi' ? 'Dọn dẹp Trend, Post & Reel đã tạo > 1 ngày cùng toàn bộ video và ảnh liên quan' : 'Clean up trends, posts & reels older than 1 day and all associated videos & images'}
                >
                  {isCleaningStorage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Film className="w-3.5 h-3.5" />
                  )}
                  <span>{lang === 'vi' ? 'Dọn Trend, Post & Reel cũ (> 1 ngày)' : 'Clean Old Trends, Posts & Reels (> 1 day)'}</span>
                </button>

                {/* Nút Xóa hết Screenshot & Video */}
                {showConfirmClean ? (
                  <div className="inline-flex items-center gap-1.5 p-1 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-lg animate-in fade-in">
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 px-1.5">
                      {lang === 'vi' ? 'Xóa tất cả file tạm?' : 'Delete all media files?'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowConfirmClean(false)}
                      disabled={isCleaningStorage}
                      className="btn btn-xs btn-ghost text-xs cursor-pointer"
                    >
                      {lang === 'vi' ? 'Hủy' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCleanStorage}
                      disabled={isCleaningStorage}
                      className="btn btn-xs bg-rose-600 hover:bg-rose-700 text-white border-rose-500 font-semibold cursor-pointer inline-flex items-center gap-1"
                    >
                      {isCleaningStorage ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                      <span>{lang === 'vi' ? 'Xác nhận xóa' : 'Confirm'}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowConfirmClean(true)}
                    disabled={(storageStats?.totalCount ?? 0) === 0 || isCleaningStorage}
                    className="btn btn-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800/80 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'vi' ? 'Xóa hết Screenshot & Video' : 'Delete All Screenshots & Videos'}
                      {storageStats?.totalCount ? ` (${storageStats.totalCount})` : ''}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: PWA APP */}
      {(activeSection === 'all' || activeSection === 'pwa') && (
        <div className="app-card p-4 sm:p-6 space-y-3 sm:space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 sm:pb-4 border-b border-app-border">
            <div className="flex items-center gap-2.5 sm:gap-3.5">
              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-indigo-50 dark:bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center shadow-sm shrink-0">
                <Smartphone className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{lang === 'vi' ? 'Cài đặt App PWA' : 'Install PWA App'}</span>
                  <span className="app-tag text-[10px] font-bold px-2 py-0.5 rounded-md text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20">
                    iOS • Android
                  </span>
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium">
                  {lang === 'vi' ? 'Cài TrendPulse lên màn hình chính dùng mượt như App gốc.' : 'Add to home screen for native app experience.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(new CustomEvent('trendpulse:install-pwa'));
              }}
              className="btn btn-md btn-primary shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>{lang === 'vi' ? 'Cài đặt ngay' : 'Install Now'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300">
            <div className="app-subcard p-3.5 rounded-xl space-y-1">
              <div className="font-bold text-slate-900 dark:text-white text-[11px] sm:text-xs flex items-center gap-1.5">
                <span>📱</span>
                <span>{lang === 'vi' ? 'iPhone / iPad (Safari)' : 'iPhone / iPad (Safari)'}</span>
              </div>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                {lang === 'vi' ? 'Mở Safari > Bấm nút Chia sẻ (Share 📤) > Chọn "Thêm vào MH chính" (Add to Home Screen).' : 'Open Safari > Tap Share (📤) > Tap "Add to Home Screen".'}
              </p>
            </div>

            <div className="app-subcard p-3.5 rounded-xl space-y-1">
              <div className="font-bold text-slate-900 dark:text-white text-[11px] sm:text-xs flex items-center gap-1.5">
                <span>🤖</span>
                <span>{lang === 'vi' ? 'Android / Chrome' : 'Android / Chrome'}</span>
              </div>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                {lang === 'vi' ? 'Bấm nút "Cài đặt ngay" ở trên hoặc Menu (⋮) > Chọn Cài đặt ứng dụng.' : 'Tap "Install Now" or tap Menu (⋮) > Install App.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: ADMIN SECURITY */}
      {(activeSection === 'all' || activeSection === 'security') && (
        <AdminSecuritySection />
      )}

      {/* SECTION 6: BACKUP & RESTORE */}
      {(activeSection === 'all' || activeSection === 'backup') && (
        <BackupRestoreSection onRefreshData={onRefreshData} />
      )}
        </div>
      )}
    </div>
  );
}
