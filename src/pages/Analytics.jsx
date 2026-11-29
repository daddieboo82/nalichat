import SectionLinks from "@/components/layout/SectionLinks";
import React from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import PullToRefresh from "@/components/layout/PullToRefresh";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { Card } from "@/components/ui/card";
import { TrendingUp, Eye, Heart, Music, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { getLikeCount } from "@/lib/engagement";
import { useAuth } from "@/lib/AuthContext";
import { onboardingStages, onboardingValidationReasons, summarizeOnboardingProgress } from "@/lib/onboardingProgress";
import { summarizeStudioActivation } from "@/lib/studioActivationSummary";
import { summarizeVisitorRetention } from "@/lib/visitorRetentionSummary";

async function listAllFunnelEvents() {
  const rows = [];
  const pageSize = 500;
  for (let skip = 0; ; skip += pageSize) {
    const page = await base44.entities.ActivationFunnel.list("-created_date", pageSize, skip);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

async function listAllUserPosts(userId) {
  const rows = [];
  const pageSize = 200;
  for (let skip = 0; ; skip += pageSize) {
    const page = await base44.entities.ArtPost.filter(
      { creator_id: userId },
      "-created_date",
      pageSize,
      skip,
    );
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
function normalizePremiumSource(rawSource) {
  const aliases = { desktop_nav: "desktop_nav_upgrade", mobile_header: "mobile_header_upgrade" };
  let source = aliases[rawSource || "unknown"] || rawSource || "unknown";
  if (/^(connect|create|discover|share|visualize|compete)_world$/.test(source)) source = `${source}_upgrade`;
  return source;
}

export default function Analytics() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = currentUser?.role === "admin";
  const [funnelWindow, setFunnelWindow] = React.useState("30d");

  const { data: funnelEvents = [], isPending: funnelPending, isError: funnelError } = useQuery({
    queryKey: ["activationFunnel", currentUser?.id],
    queryFn: async () => isAdmin ? listAllFunnelEvents() : [],
    enabled: Boolean(currentUser && isAdmin),
  });

  const filteredFunnelEvents = React.useMemo(() => {
    if (funnelWindow === "all") return funnelEvents;
    const days = funnelWindow === "7d" ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return funnelEvents.filter(event => {
      const created = new Date(event.created_date || event.created_at || 0).getTime();
      return Number.isFinite(created) && created >= cutoff;
    });
  }, [funnelEvents, funnelWindow]);

  const onboardingProgress = React.useMemo(() => summarizeOnboardingProgress(filteredFunnelEvents), [filteredFunnelEvents]);

  const challengeCounts = React.useMemo(() => {
    const accountsByEvent = Object.create(null);
    for (const { event_name, user_id } of filteredFunnelEvents) {
      if (!user_id || !event_name?.startsWith("creator_challenge_")) continue;
      (accountsByEvent[event_name] ??= new Set()).add(user_id);
    }
    return accountsByEvent;
  }, [filteredFunnelEvents]);

  const visitorRetention = React.useMemo(() => summarizeVisitorRetention(filteredFunnelEvents), [filteredFunnelEvents]);

  const messengerActivation = React.useMemo(() => {
    const countUnique = (name) => new Set(
      filteredFunnelEvents.filter(e => e.event_name === name).map(e => e.user_id || e.session_id || e.id)
    ).size;
    const viewed = countUnique("messenger_discovery_view");
    const added = countUnique("contact_added");
    const messageClicks = countUnique("messenger_discovery_message_click");
    const firstMessages = countUnique("first_message");
    return [
      { label: "Discovery Viewed", count: viewed, rate: 100 },
      { label: "Contact Added", count: added, rate: viewed > 0 ? Math.round((added / viewed) * 100) : 0 },
      { label: "Message Clicked", count: messageClicks, rate: viewed > 0 ? Math.round((messageClicks / viewed) * 100) : 0 },
      { label: "First Message", count: firstMessages, rate: viewed > 0 ? Math.round((firstMessages / viewed) * 100) : 0 },
    ];
  }, [filteredFunnelEvents]);

  const recordingDiagnostics = React.useMemo(() => summarizeStudioActivation(filteredFunnelEvents), [filteredFunnelEvents]);
  const studioActivation = React.useMemo(() => {
    const countUnique = (name) => new Set(
      filteredFunnelEvents.filter(e => e.event_name === name).map(e => e.user_id || e.session_id || e.id)
    ).size;
    const opened = countUnique("studio_open");
    const uploaded = countUnique("first_upload");
    const openerIds = new Set(filteredFunnelEvents.filter(e => e.event_name === "studio_open").map(e => e.user_id || e.session_id || e.id));
    const recorded = new Set(filteredFunnelEvents.filter(e => e.event_name === "first_studio_recording" && openerIds.has(e.user_id || e.session_id || e.id)).map(e => e.user_id || e.session_id || e.id)).size;
    const saved = new Set(filteredFunnelEvents.filter(e => e.event_name === "studio_audio_session_saved" && openerIds.has(e.user_id || e.session_id || e.id)).map(e => e.user_id || e.session_id || e.id)).size;
    return [
      { label: "Studio Opened", count: opened, rate: 100 },
      { label: "First Recording", count: recorded, rate: opened > 0 ? Math.round((recorded / opened) * 100) : 0 },
      { label: "Audio Session Saved", count: saved, rate: opened > 0 ? Math.round(saved / opened * 100) : 0 },
      { label: "First Audio Import", count: uploaded, rate: opened > 0 ? Math.round((uploaded / opened) * 100) : 0 },
    ];
  }, [filteredFunnelEvents]);

  const funnel = React.useMemo(() => {
    const steps = [
      ["homepage_view", "Homepage"], ["signup_click", "Signup Click"],
      ["registration_started", "Registration Started"], ["registration_completed", "Registered"],
      ["onboarding_complete", "Profile Setup"], ["post_login_action", "Post-login Action"],
      ["activation_complete", "Activated"], ["return_visit", "Return Visit"],
    ];
    const counts = Object.fromEntries(steps.map(([name]) => [name, new Set(
      filteredFunnelEvents.filter(e => e.event_name === name).map(e => e.user_id || e.session_id || e.id)
    ).size]));
    const base = counts.homepage_view || 0;
    return steps.map(([name, label], index) => {
      const count = counts[name] || 0;
      const previousCount = index > 0 ? counts[steps[index - 1][0]] || 0 : 0;
      return {
        name, label, count,
        rate: base > 0 ? Math.round((count / base) * 100) : 0,
        previousRate: index === 0 ? 100 : previousCount > 0 ? Math.round((count / previousCount) * 100) : 0,
        dropoff: index === 0 ? 0 : Math.max(0, previousCount - count),
      };
    });
  }, [filteredFunnelEvents]);

  const premiumConversion = React.useMemo(() => {
    const countUnique = (name) => new Set(
      filteredFunnelEvents.filter(e => e.event_name === name).map(e => e.user_id || e.session_id || e.id)
    ).size;
    const upgrades = countUnique("upgrade_click");
    const paywallViews = countUnique("paywall_view");
    const tierSelections = countUnique("paywall_tier_select");
    const checkout = countUnique("checkout_started");
    const purchases = countUnique("purchase_completed");
    const steps = [
      { label: "Upgrade Click", count: upgrades },
      { label: "Pricing Viewed", count: paywallViews },
      { label: "Plan Selected", count: tierSelections },
      { label: "Checkout Started", count: checkout },
      { label: "Purchase Confirmed", count: purchases },
    ];
    return steps.map((step, index) => ({
      ...step,
      rate: upgrades > 0 ? Math.round((step.count / upgrades) * 100) : index === 0 ? 100 : 0,
      previousRate: index === 0 ? 100 : steps[index - 1].count > 0 ? Math.round((step.count / steps[index - 1].count) * 100) : 0,
    }));
  }, [filteredFunnelEvents]);

  const premiumTrend = React.useMemo(() => {
    const days = funnelWindow === "7d" ? 7 : 30;
    if (funnelWindow === "all") return [];
    const rows = [];
    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - offset);
      const next = new Date(date); next.setDate(next.getDate() + 1);
      const daily = filteredFunnelEvents.filter(event => {
        const created = new Date(event.created_date || event.created_at || 0).getTime();
        return created >= date.getTime() && created < next.getTime();
      });
      const unique = name => new Set(daily.filter(e => e.event_name === name).map(e => e.user_id || e.session_id || e.id)).size;
      rows.push({ date: date.toLocaleDateString(undefined, { month: "short", day: "numeric" }), upgrades: unique("upgrade_click"), checkouts: unique("checkout_started"), purchases: unique("purchase_completed") });
    }
    return rows;
  }, [filteredFunnelEvents, funnelWindow]);

  const premiumTrendSummary = React.useMemo(() => {
    if (premiumTrend.length < 2) return null;
    const periodSize = Math.floor(premiumTrend.length / 2);
    const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
    const previous = premiumTrend.slice(premiumTrend.length - periodSize * 2, premiumTrend.length - periodSize);
    const recent = premiumTrend.slice(-periodSize);
    const metric = (key) => {
      const before = sum(previous, key);
      const after = sum(recent, key);
      return { before, after, change: before > 0 ? Math.round(((after - before) / before) * 100) : after > 0 ? 100 : 0 };
    };
    return { periodSize, upgrades: metric("upgrades"), checkouts: metric("checkouts"), purchases: metric("purchases") };
  }, [premiumTrend]);

  const premiumDropoff = React.useMemo(() => {
    const candidates = premiumConversion.slice(1).map((step, index) => ({
      label: `${premiumConversion[index].label} → ${step.label}`,
      lost: Math.max(0, premiumConversion[index].count - step.count),
      retention: step.previousRate,
    }));
    return candidates.sort((a, b) => b.lost - a.lost)[0] || null;
  }, [premiumConversion]);

  const premiumHealth = React.useMemo(() => {
    const unique = (name) => new Set(filteredFunnelEvents.filter(e => e.event_name === name).map(e => e.user_id || e.session_id || e.id)).size;
    const checkout = unique("checkout_started");
    const purchases = unique("purchase_completed");
    const failures = unique("purchase_failed");
    const cancellations = unique("checkout_canceled");
    return {
      checkout,
      purchases,
      failures,
      cancellations,
      completionRate: checkout > 0 ? Math.round((purchases / checkout) * 100) : 0,
      failureRate: checkout > 0 ? Math.round((failures / checkout) * 100) : 0,
    };
  }, [filteredFunnelEvents]);

  const premiumFailures = React.useMemo(() => {
    const labels = {
      premium_monthly: "Premium Monthly", premium_yearly: "Premium Yearly",
      premium_plus_monthly: "Premium Plus Monthly", premium_plus_yearly: "Premium Plus Yearly",
    };
    const rows = new Map();
    for (const event of filteredFunnelEvents) {
      if (event.event_name !== "purchase_failed") continue;
      const sku = event.metadata?.checkout_sku || event.metadata?.sku || "unknown";
      const outcome = event.metadata?.outcome || "unknown";
      const key = `${sku}:${outcome}`;
      const row = rows.get(key) || { key, sku, outcome, identities: new Set() };
      row.identities.add(event.user_id || event.session_id || event.id);
      rows.set(key, row);
    }
    return [...rows.values()]
      .map(row => ({ ...row, label: labels[row.sku] || row.sku.replace(/_/g, " ").replace(/\\b\\w/g, c => c.toUpperCase()), failures: row.identities.size }))
      .sort((a, b) => b.failures - a.failures)
      .slice(0, 8);
  }, [filteredFunnelEvents]);

  const premiumFailureSources = React.useMemo(() => {
    const rows = new Map();
    for (const event of filteredFunnelEvents) {
      if (event.event_name !== "purchase_failed") continue;
      const source = normalizePremiumSource(event.source);
      const row = rows.get(source) || { source, identities: new Set() };
      row.identities.add(event.user_id || event.session_id || event.id);
      rows.set(source, row);
    }
    return [...rows.values()].map(row => ({ source: row.source, failures: row.identities.size })).sort((a, b) => b.failures - a.failures).slice(0, 8);
  }, [filteredFunnelEvents]);

  const premiumSources = React.useMemo(() => {
    const labels = {
      desktop_nav_upgrade: "Desktop nav",
      mobile_header_upgrade: "Mobile header",
      app_upgrade_banner: "App banner",
      pricing: "Direct pricing",
    };
    const sourceMap = new Map();
    for (const event of filteredFunnelEvents) {
      if (!["upgrade_click", "checkout_started", "purchase_completed"].includes(event.event_name)) continue;
      const source = normalizePremiumSource(event.source);
      const row = sourceMap.get(source) || { source, clicks: new Set(), checkouts: new Set(), purchases: new Set() };
      const identity = event.user_id || event.session_id || event.id;
      if (event.event_name === "upgrade_click") row.clicks.add(identity);
      if (event.event_name === "checkout_started") row.checkouts.add(identity);
      if (event.event_name === "purchase_completed") row.purchases.add(identity);
      sourceMap.set(source, row);
    }
    return [...sourceMap.values()]
      .map(row => ({
        source: row.source,
        label: labels[row.source] || row.source.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
        clicks: row.clicks.size,
        checkouts: row.checkouts.size,
        purchases: row.purchases.size,
        clickToCheckout: row.clicks.size > 0 ? Math.min(100, Math.round((row.checkouts.size / row.clicks.size) * 100)) : 0,
        checkoutToPurchase: row.checkouts.size > 0 ? Math.min(100, Math.round((row.purchases.size / row.checkouts.size) * 100)) : 0,
      }))
      .filter(row => row.clicks || row.checkouts || row.purchases)
      .sort((a, b) => b.purchases - a.purchases || b.checkouts - a.checkouts || b.clicks - a.clicks)
      .slice(0, 8);
  }, [filteredFunnelEvents]);

  const premiumFeatures = React.useMemo(() => {
    const featureMap = new Map();
    for (const event of filteredFunnelEvents) {
      if (!["upgrade_click", "checkout_started", "purchase_completed"].includes(event.event_name)) continue;
      const feature = event.metadata?.upgrade_feature || event.metadata?.entitlement;
      if (!feature) continue;
      const row = featureMap.get(feature) || { feature, clicks: new Set(), checkouts: new Set(), purchases: new Set() };
      const identity = event.user_id || event.session_id || event.id;
      if (event.event_name === "upgrade_click") row.clicks.add(identity);
      if (event.event_name === "checkout_started") row.checkouts.add(identity);
      if (event.event_name === "purchase_completed") row.purchases.add(identity);
      featureMap.set(feature, row);
    }
    return [...featureMap.values()]
      .map(row => ({
        feature: row.feature,
        label: row.feature.replace(/[._]/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
        clicks: row.clicks.size,
        checkouts: row.checkouts.size,
        purchases: row.purchases.size,
        clickToCheckout: row.clicks.size > 0 ? Math.min(100, Math.round((row.checkouts.size / row.clicks.size) * 100)) : 0,
        checkoutToPurchase: row.checkouts.size > 0 ? Math.min(100, Math.round((row.purchases.size / row.checkouts.size) * 100)) : 0,
      }))
      .sort((a, b) => b.purchases - a.purchases || b.checkouts - a.checkouts || b.clicks - a.clicks)
      .slice(0, 8);
  }, [filteredFunnelEvents]);

  const premiumPlans = React.useMemo(() => {
    const labels = {
      premium_monthly: "Premium Monthly",
      premium_yearly: "Premium Yearly",
      premium_plus_monthly: "Premium Plus Monthly",
      premium_plus_yearly: "Premium Plus Yearly",
    };
    const planMap = new Map();
    for (const event of filteredFunnelEvents) {
      if (!["paywall_tier_select", "checkout_started", "purchase_completed"].includes(event.event_name)) continue;
      const sku = event.metadata?.checkout_sku || event.metadata?.sku;
      if (!sku) continue;
      const row = planMap.get(sku) || { sku, selected: new Set(), checkouts: new Set(), purchases: new Set() };
      const identity = event.user_id || event.session_id || event.id;
      if (event.event_name === "paywall_tier_select") row.selected.add(identity);
      if (event.event_name === "checkout_started") row.checkouts.add(identity);
      if (event.event_name === "purchase_completed") row.purchases.add(identity);
      planMap.set(sku, row);
    }
    return [...planMap.values()]
      .map(row => ({
        sku: row.sku,
        label: labels[row.sku] || row.sku.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
        selected: row.selected.size,
        checkouts: row.checkouts.size,
        purchases: row.purchases.size,
        selectionToCheckout: row.selected.size > 0 ? Math.min(100, Math.round((row.checkouts.size / row.selected.size) * 100)) : 0,
        checkoutToPurchase: row.checkouts.size > 0 ? Math.min(100, Math.round((row.purchases.size / row.checkouts.size) * 100)) : 0,
      }))
      .sort((a, b) => b.purchases - a.purchases || b.checkouts - a.checkouts || b.selected - a.selected);
  }, [filteredFunnelEvents]);

  const premiumCampaigns = React.useMemo(() => {
    const campaignMap = new Map();
    for (const event of filteredFunnelEvents) {
      if (!["upgrade_click", "checkout_started", "purchase_completed"].includes(event.event_name)) continue;
      const campaign = event.campaign_name || event.metadata?.campaign_name;
      const source = event.campaign_source || event.metadata?.campaign_source;
      if (!campaign && !source) continue;
      const key = `${source || "direct"}:${campaign || "unspecified"}`;
      const row = campaignMap.get(key) || { key, source: source || "Direct", campaign: campaign || "Unspecified", clicks: new Set(), checkouts: new Set(), purchases: new Set() };
      const identity = event.user_id || event.session_id || event.id;
      if (event.event_name === "upgrade_click") row.clicks.add(identity);
      if (event.event_name === "checkout_started") row.checkouts.add(identity);
      if (event.event_name === "purchase_completed") row.purchases.add(identity);
      campaignMap.set(key, row);
    }
    return [...campaignMap.values()]
      .map(row => ({ key: row.key, source: row.source, campaign: row.campaign, clicks: row.clicks.size, checkouts: row.checkouts.size, purchases: row.purchases.size }))
      .sort((a, b) => b.purchases - a.purchases || b.checkouts - a.checkouts || b.clicks - a.clicks)
      .slice(0, 8);
  }, [filteredFunnelEvents]);

  const premiumCampaignEfficiency = React.useMemo(() => premiumCampaigns.map(row => ({ ...row, clickToCheckout: row.clicks > 0 ? Math.min(100, Math.round((row.checkouts / row.clicks) * 100)) : 0, checkoutToPurchase: row.checkouts > 0 ? Math.min(100, Math.round((row.purchases / row.checkouts) * 100)) : 0 })), [premiumCampaigns]);

  const premiumAttributionCoverage = React.useMemo(() => {
    const purchaseEvents = filteredFunnelEvents.filter(event => event.event_name === "purchase_completed");
    const covered = (predicate) => purchaseEvents.filter(predicate).length;
    const total = purchaseEvents.length;
    const metric = (count) => ({ count, total, missing: Math.max(0, total - count), rate: total > 0 ? Math.round((count / total) * 100) : 0 });
    return {
      source: metric(covered(event => Boolean(event.source))),
      feature: metric(covered(event => Boolean(event.metadata?.upgrade_feature || event.metadata?.entitlement))),
      sku: metric(covered(event => Boolean(event.metadata?.checkout_sku || event.metadata?.sku))),
      campaign: metric(covered(event => Boolean(event.campaign_name || event.campaign_source || event.metadata?.campaign_name || event.metadata?.campaign_source))),
    };
  }, [filteredFunnelEvents]);

  const premiumAttributionHealth = React.useMemo(() => {
    const metrics = [premiumAttributionCoverage.source, premiumAttributionCoverage.feature, premiumAttributionCoverage.sku, premiumAttributionCoverage.campaign];
    const total = premiumAttributionCoverage.source.total;
    if (!total) return { status: "Collecting data", average: 0, weakest: null };
    const average = Math.round(metrics.reduce((sum, metric) => sum + metric.rate, 0) / metrics.length);
    const labels = ["Upgrade source", "Feature", "Plan SKU", "Campaign"];
    const weakestIndex = metrics.reduce((lowest, metric, index) => metric.rate < metrics[lowest].rate ? index : lowest, 0);
    return { status: average >= 90 ? "Strong coverage" : average >= 70 ? "Partial coverage" : "Needs attention", average, weakest: { label: labels[weakestIndex], ...metrics[weakestIndex] } };
  }, [premiumAttributionCoverage]);

  const premiumOpportunities = React.useMemo(() => {
    const weakest = (rows, key) => rows.filter(row => (row.checkouts || 0) >= 2).sort((a, b) => (a[key] || 0) - (b[key] || 0) || (b.checkouts || 0) - (a.checkouts || 0))[0] || null;
    return {
      source: weakest(premiumSources, "checkoutToPurchase"),
      feature: weakest(premiumFeatures, "checkoutToPurchase"),
      plan: weakest(premiumPlans, "checkoutToPurchase"),
      campaign: weakest(premiumCampaignEfficiency, "checkoutToPurchase"),
    };
  }, [premiumSources, premiumFeatures, premiumPlans, premiumCampaignEfficiency]);

  const premiumLeaders = React.useMemo(() => {
    const best = (rows, key, minimum = 1) => rows.filter(row => (row.purchases || 0) >= minimum).sort((a, b) => (b[key] || 0) - (a[key] || 0) || (b.checkouts || 0) - (a.checkouts || 0) || (b.purchases || 0) - (a.purchases || 0))[0] || null;
    return {
      source: best(premiumSources, "checkoutToPurchase"),
      feature: best(premiumFeatures, "checkoutToPurchase"),
      plan: best(premiumPlans, "checkoutToPurchase"),
      campaign: best(premiumCampaignEfficiency, "checkoutToPurchase"),
    };
  }, [premiumSources, premiumFeatures, premiumPlans, premiumCampaignEfficiency]);

  const premiumCampaignFailures = React.useMemo(() => {
    const rows = new Map();
    for (const event of filteredFunnelEvents) {
      if (event.event_name !== "purchase_failed") continue;
      const campaign = event.campaign_name || event.metadata?.campaign_name;
      const source = event.campaign_source || event.metadata?.campaign_source;
      if (!campaign && !source) continue;
      const key = `${source || "direct"}:${campaign || "unspecified"}`;
      const row = rows.get(key) || { key, source: source || "Direct", campaign: campaign || "Unspecified", identities: new Set() };
      row.identities.add(event.user_id || event.session_id || event.id);
      rows.set(key, row);
    }
    return [...rows.values()].map(row => ({ key: row.key, source: row.source, campaign: row.campaign, failures: row.identities.size })).sort((a, b) => b.failures - a.failures).slice(0, 8);
  }, [filteredFunnelEvents]);

  const { data: userPosts = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["userAnalytics", currentUser?.id],
    queryFn: () =>
      currentUser
        ? listAllUserPosts(currentUser.id)
        : [],
    enabled: !!currentUser,
  });

  // Calculate aggregate stats
  const { totalViews, totalLikes, avgLikesPerTrack, trackData, growthData } = React.useMemo(() => {
    const views = userPosts.reduce((sum, p) => sum + (p.views || 0), 0);
    const likes = userPosts.reduce((sum, p) => sum + getLikeCount(p), 0);
    const avgLikes = userPosts.length > 0 ? (likes / userPosts.length).toFixed(1) : 0;

    const tData = [...userPosts]
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 10)
      .map(p => ({
        name: p.title?.substring(0, 15) || "Untitled",
        views: p.views || 0,
        likes: getLikeCount(p),
      }));

    const gData = [...userPosts]
      .sort((a, b) => {
        const da = a.created_date && !isNaN(new Date(a.created_date).getTime()) ? new Date(a.created_date).getTime() : 0;
        const db = b.created_date && !isNaN(new Date(b.created_date).getTime()) ? new Date(b.created_date).getTime() : 0;
        return da - db;
      })
      .reduce((acc, post, idx) => {
        const lastEntry = acc[acc.length - 1] || { views: 0, likes: 0 };
        acc.push({
          track: idx + 1,
          views: lastEntry.views + (post.views || 0),
          likes: lastEntry.likes + getLikeCount(post),
        });
        return acc;
      }, [])
      .slice(Math.max(0, userPosts.length - 10));

    return { totalViews: views, totalLikes: likes, avgLikesPerTrack: avgLikes, trackData: tData, growthData: gData };
  }, [userPosts]);

  const statCards = [
    { label: "Total Views", value: totalViews, icon: Eye, color: "text-blue-500" },
    { label: "Total Likes", value: totalLikes, icon: Heart, color: "text-red-500" },
    { label: "Tracks Uploaded", value: userPosts.length, icon: Music, color: "text-primary" },
    { label: "Avg Likes/Track", value: avgLikesPerTrack, icon: TrendingUp, color: "text-accent" },
  ];

  return (
    <PullToRefresh onRefresh={async () => { queryClient.invalidateQueries({ queryKey: ["userAnalytics"] }); }} className="flex h-full flex-col overflow-y-auto bg-background">
      {/* Header */}
      <div className="border-b border-border/70 bg-gradient-to-r from-primary/10 via-background to-accent/5 px-4 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:p-6">
        <h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">Analytics</h1>
        {!isLoading && !isError && <div className="mt-3">
          <SectionLinks label="Analytics sections" sections={[
            ...(isAdmin ? [["analytics-retention", "Visitor retention"], ["analytics-activation", "Activation"]] : []),
            ["analytics-tracks", "Track performance"],
          ]} />
        </div>}
      </div>

      {/* Content */}
      <div className="flex-1 space-y-5 px-4 py-5 pb-[max(6rem,env(safe-area-inset-bottom))] sm:space-y-6 sm:p-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-20" aria-live="polite">
            <Loader2 className="w-6 h-6 animate-spin text-primary" aria-hidden="true" />
            <span className="sr-only">Loading analytics</span>
          </div>
        ) : isError ? (
          <div className="ui-surface rounded-2xl border border-destructive/40 bg-card/60 p-6 text-center" role="alert">
            <h2 className="font-heading text-lg font-semibold">Analytics unavailable</h2>
            <p className="mt-2 text-sm text-muted-foreground">We couldn't load your release data, so the app won't show misleading zero totals.</p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="ui-hover mt-4 min-h-11 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
        {isAdmin && (
          <Card id="analytics-retention" tabIndex={-1} className="scroll-mt-4 ui-surface rounded-2xl border border-primary/20 bg-card/60 p-4 sm:p-5">
            <h2 className="font-heading text-lg font-semibold">Visitor Retention — Recorded Sessions</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Each session contributes its highest recorded foreground duration when a page-hide, visibility change, or cleanup event captures that duration. Historical periods may include automated test visits.</p>
            {visitorRetention.checkpointOnly > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">Only checkpoints were captured for {visitorRetention.checkpointOnly} sessions. Their final durations are unknown.</p>
            )}
            <div className="mt-4 rounded-xl border border-border/60 bg-background/40 p-3">
              <p className="text-xs text-muted-foreground">Average observed foreground time (includes partial visits)</p>
              <p className="mt-1 text-xl font-bold tabular-nums">{visitorRetention.observed.average == null ? "Not measured" : `${visitorRetention.observed.average}s`}</p>
              <p className="mt-1 text-xs text-muted-foreground">{visitorRetention.observed.sessions} measured sessions. This is an observed lower bound for these sessions, not a complete average of all visits.</p>
            </div>
            {visitorRetention.sessions === 0 ? (
              <p className="mt-4 rounded-xl border border-border/60 bg-background/40 p-3 text-sm text-muted-foreground">No exit-based session durations in the selected period. See observed foreground time above.</p>
            ) : (
              <>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    ['Recorded sessions', visitorRetention.sessions],
                    ['Median engaged time', `${visitorRetention.median}s`],
                    ['Average engaged time', `${visitorRetention.average}s`],
                    ['Under 10 seconds', `${visitorRetention.under10}% (${visitorRetention.under10Count})`],
                  ].map(([label, value]) => <div key={label} className="rounded-xl border border-border/60 bg-background/40 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-bold tabular-nums">{value}</p></div>)}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">{visitorRetention.sessions < 30 ? 'Small sample: avoid conclusions until more real visitor sessions are recorded.' : 'Compare with the 7-day and 30-day filters above. Older periods may include automated test traffic.'}</p>
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  {[["Landing page", visitorRetention.byLanding], ["Traffic source", visitorRetention.bySource], ["Device", visitorRetention.byDevice]].map(([title, groups]) => (
                    <div key={title} className="overflow-hidden rounded-xl border border-border/60">
                      <h3 className="border-b border-border/60 p-3 text-sm font-semibold">{title}</h3>
                      <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="text-muted-foreground"><tr><th className="p-2">{title}</th><th className="p-2">Sessions</th><th className="p-2">Median</th><th className="p-2">Under 10s</th></tr></thead><tbody>{groups.map(row => <tr key={row.label} className="border-t border-border/40"><td className="max-w-[160px] truncate p-2" title={row.label}>{row.label}</td><td className="p-2 tabular-nums">{row.sessions}</td><td className="p-2 tabular-nums">{row.median}s</td><td className="p-2 tabular-nums">{row.under10}%</td></tr>)}</tbody></table></div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>
        )}
        {isAdmin && (
          <Card id="analytics-activation" tabIndex={-1} className="scroll-mt-4 ui-surface rounded-2xl border border-primary/20 bg-card/60 p-4 backdrop-blur-xl sm:p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-heading text-lg font-semibold tracking-tight">Visitor Activation Funnel</h2>
                <p className="mt-1 text-sm text-muted-foreground">Unique users or sessions across the complete stored activation history.</p>
              </div>
              <div className="flex items-center gap-2">
                {[['7d', '7 days'], ['30d', '30 days'], ['all', 'All']].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setFunnelWindow(value)}
                    className={`min-h-11 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary/40 ${funnelWindow === value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background/50 text-muted-foreground hover:text-foreground'}`}
                  >
                    {label}
                  </button>
                ))}
                <span className="ml-1 text-xs text-muted-foreground">Admin</span>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
              {funnel.map((step, index) => (
                <div key={step.name} className="rounded-2xl border border-border/60 bg-background/40 p-3">
                  <p className="text-xs font-medium text-muted-foreground">{step.label}</p>
                  <p className="mt-2 text-2xl font-heading font-bold tabular-nums">{step.count}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {index === 0 ? "Baseline" : `${step.previousRate}% from prior · ${step.rate}% overall`}
                  </p>
                  {index > 0 && step.dropoff > 0 && (
                    <p className="mt-1 text-[11px] text-muted-foreground/80">{step.dropoff} drop-off</p>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-5 border-t border-border/60 pt-4">
              <h3 className="font-heading text-sm font-semibold">Where profile setup stopped</h3>
              {funnelError ? (
                <p className="mt-1 text-xs text-destructive">Could not load setup analytics.</p>
              ) : funnelPending ? (
                <p className="mt-1 text-xs text-muted-foreground">Loading setup analytics…</p>
              ) : (
                <>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Last recorded step for {onboardingProgress.accounts} accounts in this period. A recorded completion takes priority.
                    {" "}{onboardingProgress.unlinkedEvents} events without an account ID were excluded. Accounts with no events are absent.
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {onboardingStages.map(([name, label]) => (
                      <div key={name} className="rounded-xl border border-border/60 bg-background/40 p-3">
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="mt-1 text-lg font-bold tabular-nums">{onboardingProgress.counts[name]}</dd>
                      </div>
                    ))}
                  </dl>
                  <h4 className="mt-4 text-xs font-semibold">Reasons for the last validation block</h4>
                  {onboardingProgress.counts.onboarding_validation_blocked > 0 ? (
                    <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
                      {onboardingValidationReasons.map(([reason, label]) => (
                        <div key={reason} className="flex items-center gap-2">
                          <dt>{label}</dt>
                          <dd className="font-semibold tabular-nums text-foreground">{onboardingProgress.validationCounts[reason]}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">No accounts ended on a recorded validation block in this period.</p>
                  )}
                </>
              )}
              <h3 className="mt-5 font-heading text-sm font-semibold">Creator challenge</h3>
              <p className="mt-1 text-xs text-muted-foreground">Distinct signed-in accounts per event in this period.</p>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                {[
                  ["creator_challenge_open", "Opened challenge upload"],
                  ["creator_challenge_publish", "Published from challenge"],
                ].map(([eventName, label]) => (
                  <div key={eventName} className="rounded-xl border border-border/60 bg-background/40 p-3">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums">{funnelPending || funnelError ? "—" : (challengeCounts[eventName]?.size ?? 0)}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="mt-5 border-t border-border/60 pt-4">
              <div className="mb-3">
                <h3 className="font-heading text-sm font-semibold">Premium Conversion</h3>
                <p className="mt-1 text-xs text-muted-foreground">See whether upgrade interest is turning into confirmed subscriptions.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {premiumConversion.map((step, index) => (
                  <div key={step.label} className="rounded-2xl border border-border/60 bg-background/40 p-3">
                    <p className="text-xs font-medium text-muted-foreground">{step.label}</p>
                    <p className="mt-2 text-xl font-heading font-bold tabular-nums">{step.count}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{index === 0 ? "Baseline" : `${step.previousRate}% from prior · ${step.rate}% overall`}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">Premium stages count unique users/sessions within the selected date range. Users can enter Pricing directly, so stage totals are directional and may not always decrease step-by-step.</p>
              {premiumTrendSummary && (
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {[["Upgrade clicks", premiumTrendSummary.upgrades], ["Checkouts", premiumTrendSummary.checkouts], ["Purchases", premiumTrendSummary.purchases]].map(([label, metric]) => <div key={label} className="rounded-2xl border border-border/60 bg-background/40 p-3"><p className="text-xs font-medium text-muted-foreground">{label} trend</p><p className="mt-2 text-lg font-heading font-bold tabular-nums">{metric.change > 0 ? "+" : ""}{metric.change}%</p><p className="mt-1 text-[11px] text-muted-foreground">Recent {premiumTrendSummary.periodSize}d vs prior {premiumTrendSummary.periodSize}d · {metric.before} → {metric.after}</p></div>)}
                </div>
              )}
              {premiumTrend.length > 0 && (
                <div className="mt-4 h-56 rounded-2xl border border-border/60 bg-background/30 p-3">
                  <p className="mb-2 text-xs font-semibold">Premium conversion trend</p>
                  <ResponsiveContainer width="100%" height="88%"><LineChart data={premiumTrend}><CartesianGrid strokeDasharray="3 3" opacity={0.2} /><XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd" /><YAxis allowDecimals={false} tick={{ fontSize: 10 }} /><Tooltip /><Legend /><Line type="monotone" dataKey="upgrades" name="Upgrade clicks" stroke="currentColor" dot={false} /><Line type="monotone" dataKey="checkouts" name="Checkouts" stroke="currentColor" strokeDasharray="5 3" dot={false} /><Line type="monotone" dataKey="purchases" name="Purchases" stroke="currentColor" strokeDasharray="2 2" dot={false} /></LineChart></ResponsiveContainer>
                </div>
              )}
              {premiumDropoff?.lost > 0 && (
                <div className="mt-4 rounded-2xl border border-border/60 bg-background/40 p-3">
                  <p className="text-xs font-semibold">Largest Premium drop-off</p>
                  <p className="mt-1 text-sm font-heading font-bold">{premiumDropoff.label}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{premiumDropoff.lost} fewer unique users/sessions reached the next stage · {premiumDropoff.retention}% stage retention.</p>
                </div>
              )}
              {(premiumHealth.checkout > 0 || premiumHealth.cancellations > 0 || premiumHealth.failures > 0 || premiumHealth.purchases > 0) && (
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-border/60 bg-background/40 p-3"><p className="text-xs font-medium text-muted-foreground">Checkout completion</p><p className="mt-2 text-xl font-heading font-bold tabular-nums">{premiumHealth.checkout ? `${premiumHealth.completionRate}%` : "—"}</p><p className="mt-1 text-xs text-muted-foreground">{premiumHealth.purchases} confirmed of {premiumHealth.checkout} checkout starters</p></div>
                  <div className="rounded-2xl border border-border/60 bg-background/40 p-3"><p className="text-xs font-medium text-muted-foreground">Purchase failures</p><p className="mt-2 text-xl font-heading font-bold tabular-nums">{premiumHealth.failures}</p><p className="mt-1 text-xs text-muted-foreground">{premiumHealth.checkout ? `${premiumHealth.failureRate}% of checkout starters` : "No checkout starts in this date range"}</p></div>
                  <div className="rounded-2xl border border-border/60 bg-background/40 p-3"><p className="text-xs font-medium text-muted-foreground">PayPal cancellations</p><p className="mt-2 text-xl font-heading font-bold tabular-nums">{premiumHealth.cancellations}</p><p className="mt-1 text-xs text-muted-foreground">Explicit cancel returns recorded by NaliChat</p></div>
                </div>
              )}
              {premiumAttributionCoverage.source.total > 0 && (
                <div className="mt-4 rounded-2xl border border-border/60 bg-background/30 p-4">
                  <p className="text-xs font-semibold">Purchase attribution coverage</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">How much of confirmed Premium purchase history includes the context needed for source, feature, plan, and campaign reporting.</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Upgrade source", premiumAttributionCoverage.source], ["Feature", premiumAttributionCoverage.feature], ["Plan SKU", premiumAttributionCoverage.sku], ["Campaign", premiumAttributionCoverage.campaign]].map(([label, metric]) => <div key={label} className="rounded-xl border border-border/50 p-3"><p className="text-[11px] text-muted-foreground">{label}</p><p className="mt-1 text-lg font-bold tabular-nums">{metric.rate}%</p><p className="text-[11px] text-muted-foreground">{metric.count} of {metric.total} purchases attributed · {metric.missing} missing</p></div>)}</div>
                  <div className="mt-3 rounded-xl border border-border/50 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[11px] text-muted-foreground">Attribution health</p><p className="text-sm font-semibold">{premiumAttributionHealth.status}</p></div><p className="text-lg font-bold tabular-nums">{premiumAttributionHealth.average}% avg</p></div>{premiumAttributionHealth.weakest && <p className="mt-2 text-[11px] text-muted-foreground">Weakest coverage: {premiumAttributionHealth.weakest.label} at {premiumAttributionHealth.weakest.rate}% ({premiumAttributionHealth.weakest.missing} missing).</p>}</div>
                </div>
              )}
              {Object.values(premiumLeaders).some(Boolean) && (
                <div className="mt-4 rounded-2xl border border-border/60 bg-background/30 p-4">
                  <p className="text-xs font-semibold">Premium conversion leaders</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Highest checkout-to-paid rate among rows with at least one confirmed purchase in this date range.</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Source", premiumLeaders.source], ["Feature", premiumLeaders.feature], ["Plan", premiumLeaders.plan], ["Campaign", premiumLeaders.campaign]].filter(([, row]) => row).map(([kind, row]) => <div key={kind} className="rounded-xl border border-border/50 p-3"><p className="text-[11px] text-muted-foreground">{kind}</p><p className="mt-1 text-sm font-semibold">{row.label || row.campaign || row.source || row.sku}</p><p className="mt-1 text-lg font-bold tabular-nums">{row.checkoutToPurchase}%</p><p className="text-[11px] text-muted-foreground">{row.purchases} paid / {row.checkouts} checkout{row.checkouts === 1 ? "" : "s"}{row.checkouts < 3 ? " · Early signal" : ""}</p></div>)}</div>
                </div>
              )}
              {Object.values(premiumOpportunities).some(Boolean) && (
                <div className="mt-4 rounded-2xl border border-border/60 bg-background/30 p-4">
                  <p className="text-xs font-semibold">Premium conversion opportunities</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Lowest checkout-to-paid rate among rows with at least two checkout starts. Use this as a diagnostic signal, not a causal conclusion.</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Source", premiumOpportunities.source], ["Feature", premiumOpportunities.feature], ["Plan", premiumOpportunities.plan], ["Campaign", premiumOpportunities.campaign]].filter(([, row]) => row).map(([kind, row]) => <div key={kind} className="rounded-xl border border-border/50 p-3"><p className="text-[11px] text-muted-foreground">{kind}</p><p className="mt-1 text-sm font-semibold">{row.label || row.campaign || row.source || row.sku}</p><p className="mt-1 text-lg font-bold tabular-nums">{row.checkoutToPurchase}%</p><p className="text-[11px] text-muted-foreground">{row.checkouts} checkout starts</p></div>)}</div>
                </div>
              )}
              {premiumFailures.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-2xl border border-border/60 bg-background/30">
                  <div className="border-b border-border/60 p-3"><p className="text-xs font-semibold">Premium failure breakdown</p><p className="mt-1 text-[11px] text-muted-foreground">Separate checkout-start errors from payment verification failures by subscription plan.</p></div>
                  <table className="w-full min-w-[520px] text-left text-xs"><thead className="border-b border-border/60 text-muted-foreground"><tr><th className="p-3 font-semibold">Plan</th><th className="p-3 font-semibold">Failure type</th><th className="p-3 font-semibold">Affected</th></tr></thead><tbody>{premiumFailures.map(row => <tr key={row.key} className="border-b border-border/40 last:border-0"><td className="p-3 font-medium">{row.label}</td><td className="p-3">{row.outcome.replace(/_/g, " ")}</td><td className="p-3 font-bold tabular-nums">{row.failures}</td></tr>)}</tbody></table>
                </div>
              )}
              {premiumFailureSources.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-2xl border border-border/60 bg-background/30">
                  <div className="border-b border-border/60 p-3"><p className="text-xs font-semibold">Failures by upgrade source</p><p className="mt-1 text-[11px] text-muted-foreground">Shows where users entered the Premium journey before a persisted purchase failure.</p></div>
                  <table className="w-full min-w-[420px] text-left text-xs"><thead className="border-b border-border/60 text-muted-foreground"><tr><th className="p-3 font-semibold">Upgrade source</th><th className="p-3 font-semibold">Affected</th></tr></thead><tbody>{premiumFailureSources.map(row => <tr key={row.source} className="border-b border-border/40 last:border-0"><td className="p-3 font-medium">{row.source.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())}</td><td className="p-3 font-bold tabular-nums">{row.failures}</td></tr>)}</tbody></table>
                </div>
              )}
              {premiumSources.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-2xl border border-border/60 bg-background/30">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="border-b border-border/60 text-muted-foreground">
                      <tr><th className="p-3 font-semibold">Upgrade source</th><th className="p-3 font-semibold">Clicks</th><th className="p-3 font-semibold">Checkout</th><th className="p-3 font-semibold">Purchases</th><th className="p-3 font-semibold">Click → checkout</th><th className="p-3 font-semibold">Checkout → paid</th></tr>
                    </thead>
                    <tbody>
                      {premiumSources.map(row => (
                        <tr key={row.source} className="border-b border-border/40 last:border-0">
                          <td className="p-3 font-medium">{row.label}</td><td className="p-3 tabular-nums">{row.clicks}</td><td className="p-3 tabular-nums">{row.checkouts}</td><td className="p-3 font-bold tabular-nums">{row.purchases}</td><td className="p-3 tabular-nums">{row.clickToCheckout}%</td><td className="p-3 font-bold tabular-nums">{row.checkoutToPurchase}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {premiumCampaignFailures.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-2xl border border-border/60 bg-background/30">
                  <div className="border-b border-border/60 p-3"><p className="text-xs font-semibold">Campaign purchase failures</p><p className="mt-1 text-[11px] text-muted-foreground">Shows persisted purchase failures tied to marketing attribution.</p></div>
                  <table className="w-full min-w-[520px] text-left text-xs"><thead className="border-b border-border/60 text-muted-foreground"><tr><th className="p-3 font-semibold">Source</th><th className="p-3 font-semibold">Campaign</th><th className="p-3 font-semibold">Affected</th></tr></thead><tbody>{premiumCampaignFailures.map(row => <tr key={row.key} className="border-b border-border/40 last:border-0"><td className="p-3 font-medium">{row.source}</td><td className="p-3">{row.campaign}</td><td className="p-3 font-bold tabular-nums">{row.failures}</td></tr>)}</tbody></table>
                </div>
              )}
              {premiumCampaigns.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-2xl border border-border/60 bg-background/30">
                  <div className="border-b border-border/60 p-3"><p className="text-xs font-semibold">Premium campaign performance</p><p className="mt-1 text-[11px] text-muted-foreground">Connect marketing campaigns to upgrade intent and confirmed subscriptions.</p></div>
                  <table className="w-full min-w-[820px] text-left text-xs">
                    <thead className="border-b border-border/60 text-muted-foreground"><tr><th className="p-3 font-semibold">Source</th><th className="p-3 font-semibold">Campaign</th><th className="p-3 font-semibold">Clicks</th><th className="p-3 font-semibold">Checkout</th><th className="p-3 font-semibold">Purchases</th><th className="p-3 font-semibold">Click → checkout</th><th className="p-3 font-semibold">Checkout → paid</th></tr></thead>
                    <tbody>{premiumCampaignEfficiency.map(row => <tr key={row.key} className="border-b border-border/40 last:border-0"><td className="p-3 font-medium">{row.source}</td><td className="p-3">{row.campaign}</td><td className="p-3 tabular-nums">{row.clicks}</td><td className="p-3 tabular-nums">{row.checkouts}</td><td className="p-3 font-bold tabular-nums">{row.purchases}</td><td className="p-3 tabular-nums">{row.clickToCheckout}%</td><td className="p-3 font-bold tabular-nums">{row.checkoutToPurchase}%</td></tr>)}</tbody>
                  </table>
                </div>
              )}
              {premiumPlans.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-2xl border border-border/60 bg-background/30">
                  <div className="border-b border-border/60 p-3"><p className="text-xs font-semibold">Premium plan performance</p><p className="mt-1 text-[11px] text-muted-foreground">See which subscription options users select and which plans complete purchase.</p></div>
                  <table className="w-full min-w-[520px] text-left text-xs">
                    <thead className="border-b border-border/60 text-muted-foreground"><tr><th className="p-3 font-semibold">Plan</th><th className="p-3 font-semibold">Selected</th><th className="p-3 font-semibold">Checkout</th><th className="p-3 font-semibold">Purchases</th><th className="p-3 font-semibold">Select → checkout</th><th className="p-3 font-semibold">Checkout → paid</th></tr></thead>
                    <tbody>{premiumPlans.map(row => <tr key={row.sku} className="border-b border-border/40 last:border-0"><td className="p-3 font-medium">{row.label}</td><td className="p-3 tabular-nums">{row.selected}</td><td className="p-3 tabular-nums">{row.checkouts}</td><td className="p-3 font-bold tabular-nums">{row.purchases}</td><td className="p-3 tabular-nums">{row.selectionToCheckout}%</td><td className="p-3 font-bold tabular-nums">{row.checkoutToPurchase}%</td></tr>)}</tbody>
                  </table>
                </div>
              )}
              {premiumFeatures.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-2xl border border-border/60 bg-background/30">
                  <div className="border-b border-border/60 p-3"><p className="text-xs font-semibold">Premium feature demand</p><p className="mt-1 text-[11px] text-muted-foreground">Which locked creator tools are driving upgrade intent and purchases.</p></div>
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="border-b border-border/60 text-muted-foreground"><tr><th className="p-3 font-semibold">Feature</th><th className="p-3 font-semibold">Clicks</th><th className="p-3 font-semibold">Checkout</th><th className="p-3 font-semibold">Purchases</th><th className="p-3 font-semibold">Click → checkout</th><th className="p-3 font-semibold">Checkout → paid</th></tr></thead>
                    <tbody>{premiumFeatures.map(row => <tr key={row.feature} className="border-b border-border/40 last:border-0"><td className="p-3 font-medium">{row.label}</td><td className="p-3 tabular-nums">{row.clicks}</td><td className="p-3 tabular-nums">{row.checkouts}</td><td className="p-3 font-bold tabular-nums">{row.purchases}</td><td className="p-3 tabular-nums">{row.clickToCheckout}%</td><td className="p-3 font-bold tabular-nums">{row.checkoutToPurchase}%</td></tr>)}</tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="mt-5 grid gap-5 border-t border-border/60 pt-4 lg:grid-cols-2">
              <div>
                <div className="mb-3">
                  <h3 className="font-heading text-sm font-semibold">Messenger Activation</h3>
                  <p className="mt-1 text-xs text-muted-foreground">See whether creator discovery is turning into conversations.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {messengerActivation.map((step, index) => (
                    <div key={step.label} className="rounded-2xl border border-border/60 bg-background/40 p-3">
                      <p className="text-xs font-medium text-muted-foreground">{step.label}</p>
                      <p className="mt-2 text-xl font-heading font-bold tabular-nums">{step.count}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{index === 0 ? "Baseline" : `${step.rate}% of discovery viewers`}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-3">
                  <h3 className="font-heading text-sm font-semibold">Studio Activation</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Track first recordings and audio imports. Recording conversion counts matching Studio opener identities in the selected date range.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {studioActivation.map((step, index) => (
                    <div key={step.label} className="rounded-2xl border border-border/60 bg-background/40 p-3">
                      <p className="text-xs font-medium text-muted-foreground">{step.label}</p>
                      <p className="mt-2 text-xl font-heading font-bold tabular-nums">{step.count}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{index === 0 ? "Baseline" : `${step.rate}% of Studio openers`}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 space-y-2 rounded-2xl border border-border/60 p-3 text-xs">
                  <p className="font-semibold">Recording diagnostics</p>
                  {[["Microphone requests", "studio_mic_requested"], ["Recording starts", "studio_mic_started"], ["Microphone failures", "studio_mic_failed"], ["Capture failures", "studio_capture_failed"]].map(([label, key]) => <div key={key} className="flex justify-between gap-2"><span>{label}</span><strong>{recordingDiagnostics.counts[key]}</strong></div>)}
                  {Object.entries(recordingDiagnostics.failures).map(([reason, count]) => <div key={reason} className="flex justify-between gap-2 text-muted-foreground"><span>{reason.replaceAll("_", " ")}</span><span>{count}</span></div>)}
                  <p className="pt-2 font-semibold">Audio session save diagnostics</p>
                  {[["Save attempts", "studio_audio_save_attempted"], ["Confirmed audio saves", "studio_audio_session_saved"], ["Save failures", "studio_audio_save_failed"], ["Newer edits still unsaved", "studio_audio_save_incomplete"]].map(([label, key]) => <div key={key} className="flex justify-between gap-2"><span>{label}</span><strong>{recordingDiagnostics.counts[key]}</strong></div>)}
                  {Object.entries(recordingDiagnostics.saveFailures).map(([reason, count]) => <div key={reason} className="flex justify-between gap-2 text-muted-foreground"><span>{reason.replaceAll("_", " ")}</span><span>{count}</span></div>)}
                  <p className="text-muted-foreground">Save attempt tracking began with the new release; older successful saves may not have a corresponding attempt.</p>
                  <p>Median signup to first recording: <strong>{recordingDiagnostics.medianMinutes === null ? "Insufficient matched data" : `${recordingDiagnostics.medianMinutes.toFixed(1)} min`}</strong></p>
                  <p className="text-muted-foreground">{recordingDiagnostics.matchedAccounts} matched accounts in the selected period. Diagnostic counts are events, not unique users.</p>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Stat Cards */}
        <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {statCards.map((stat, i) => {
            const Icon = stat.icon;
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
              >
                <Card className="ui-surface ui-hover h-full rounded-2xl border border-border/60 bg-card/50 p-4 backdrop-blur-xl hover:border-border hover:bg-card/70 sm:p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-muted-foreground font-medium">{stat.label}</p>
                      <p className="text-xl sm:text-2xl font-heading font-bold mt-2 tabular-nums">{stat.value}</p>
                    </div>
                    <Icon className={`w-7 h-7 sm:w-8 sm:h-8 ${stat.color} opacity-70`} />
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
          {/* Top Tracks */}
          <Card className="ui-surface overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-4 backdrop-blur-xl sm:p-5">
            <h2 className="mb-4 font-heading font-semibold tracking-tight">Top Tracks by Views</h2>
            {trackData.length > 0 ? (
              <div className="-mx-2 overflow-x-auto px-2"><div className="min-w-[520px]"><ResponsiveContainer width="100%" height={300}>
                <BarChart data={trackData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} />
                  <Bar dataKey="views" fill="hsl(var(--primary))" />
                </BarChart>
              </ResponsiveContainer></div></div>
            ) : (
              <p className="text-muted-foreground text-sm py-12 text-center">No data yet. Upload tracks to see analytics.</p>
            )}
          </Card>

          {/* Catalog totals by release */}
          <Card className="ui-surface overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-4 backdrop-blur-xl sm:p-5">
            <h2 className="mb-4 font-heading font-semibold tracking-tight">Catalog Totals by Release</h2>
            {growthData.length > 0 ? (
              <div className="-mx-2 overflow-x-auto px-2"><div className="min-w-[520px]"><ResponsiveContainer width="100%" height={300}>
                <LineChart data={growthData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="track" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} />
                  <Legend />
                  <Line type="monotone" dataKey="views" stroke="hsl(var(--primary))" dot={false} strokeWidth={2} />
                  <Line type="monotone" dataKey="likes" stroke="hsl(var(--accent))" dot={false} strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer></div></div>
            ) : (
              <p className="text-muted-foreground text-sm py-12 text-center">No data yet. Upload tracks to see analytics.</p>
            )}
          </Card>
        </div>

        {/* Detailed Track List */}
        {userPosts.length > 0 && (
          <Card id="analytics-tracks" tabIndex={-1} className="scroll-mt-4 ui-surface overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-4 backdrop-blur-xl sm:p-5">
            <h2 className="mb-4 font-heading font-semibold tracking-tight">Track Performance</h2>
            <div className="no-scrollbar -mx-1 overflow-x-auto rounded-xl px-1">
              <table className="w-full min-w-[560px] text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-2 px-3 text-muted-foreground font-medium">Track</th>
                    <th className="text-center py-2 px-3 text-muted-foreground font-medium">Views</th>
                    <th className="text-center py-2 px-3 text-muted-foreground font-medium">Likes</th>
                    <th className="text-center py-2 px-3 text-muted-foreground font-medium">Engagement</th>
                  </tr>
                </thead>
                <tbody>
                  {userPosts.map((post) => {
                    const likeCount = getLikeCount(post);
                    const engagement = post.views > 0 ? ((likeCount / post.views) * 100).toFixed(1) : 0;
                    return (
                      <tr key={post.id} className="border-b border-border transition-colors hover:bg-secondary/30">
                        <td className="py-3 px-3 truncate max-w-xs">{post.title}</td>
                        <td className="text-center py-3 px-3">{post.views || 0}</td>
                        <td className="text-center py-3 px-3 text-primary font-semibold">{likeCount}</td>
                        <td className="text-center py-3 px-3 text-accent">{engagement}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
          </>
        )}
      </div>
    </PullToRefresh>
  );
}