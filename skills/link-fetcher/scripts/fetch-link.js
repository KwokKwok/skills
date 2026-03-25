#!/usr/bin/env node

/**
 * Smart Link Fetcher
 *
 * Strategy:
 * - X/Twitter: Jina Reader
 * - WeChat (mp.weixin.qq.com): agent-browser → Jina Reader
 * - Others: Jina Reader → agent-browser
 */

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Platform detection patterns
const PATTERNS = {
  twitter: /(?:^|\.)?(x\.com|twitter\.com)/,
  wechat: /(?:^|\.)?mp\.weixin\.qq\.com/,
};

// Colors for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  red: '\x1b[31m',
};

function log(level, message) {
  const prefix = {
    info: `${colors.blue}ℹ${colors.reset}`,
    success: `${colors.green}✓${colors.reset}`,
    warn: `${colors.yellow}⚠${colors.reset}`,
    error: `${colors.red}✗${colors.reset}`,
  }[level];
  console.log(`${prefix} ${message}`);
}

function detectPlatform(url) {
  const hostname = new URL(url).hostname;

  if (PATTERNS.twitter.test(hostname)) return 'twitter';
  if (PATTERNS.wechat.test(hostname)) return 'wechat';

  return 'general';
}

function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => { stdout += data.toString(); });
    proc.stderr.on('data', (data) => { stderr += data.toString(); });

    proc.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr || `Command failed with code ${code}`));
    });

    proc.on('error', reject);
  });
}

// Method 1: Jina Reader
async function fetchWithJina(url) {
  log('info', 'Trying Jina Reader...');

  try {
    const jinaUrl = `https://r.jina.ai/${url}`;
    const response = await runCommand('curl', [
      '-s', jinaUrl,
      '-H', 'Accept: text/markdown',
      '-H', 'User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    ]);

    // Check if content is valid (not an error page)
    if (response.includes('Warning: This page maybe requiring CAPTCHA')) {
      throw new Error('CAPTCHA required');
    }

    if (response.length < 100) {
      throw new Error('Content too short, might be error page');
    }

    log('success', 'Jina Reader succeeded!');
    return { method: 'Jina Reader', content: response };
  } catch (err) {
    log('warn', `Jina Reader failed: ${err.message}`);
    return null;
  }
}

// Strip script/style/noscript tags to reduce HTML size before sending to defuddle
function stripNonContent(html) {
  return html.replace(/<(script|style|noscript|svg|link|meta)[^>]*>[\s\S]*?<\/\1>/gi, '')
             .replace(/<(script|style|noscript|link|meta|svg)[^>]*\/>/gi, '');
}

// HTML to Markdown via defuddle.md API
async function htmlToMarkdown(html) {
  const cleaned = stripNonContent(html);
  // Write to temp file to avoid E2BIG on large pages
  const tmpFile = path.join(os.tmpdir(), `defuddle-${Date.now()}.json`);
  try {
    fs.writeFileSync(tmpFile, JSON.stringify({ html: cleaned }));
    const response = await runCommand('curl', [
      '-s', '-X', 'POST', 'https://defuddle.md/api/parse',
      '-H', 'Content-Type: application/json',
      '-H', 'User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      '-d', `@${tmpFile}`,
    ]);

    const data = JSON.parse(response);
    return { markdown: data.content, title: data.title };
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

// Platform-specific content selectors for better extraction
const CONTENT_SELECTORS = {
  wechat: { content: '#js_content', title: '#activity-name' },
};

// Method 2: agent-browser + defuddle
async function fetchWithBrowser(url) {
  log('info', 'Trying agent-browser...');

  try {
    // Check if agent-browser is available
    await runCommand('command', ['-v', 'agent-browser']);

    // Open the page
    await runCommand('agent-browser', ['open', url]);
    await runCommand('agent-browser', ['wait', '--load', 'networkidle']);

    const platform = detectPlatform(url);
    const selectors = CONTENT_SELECTORS[platform];

    let html, plainText, pageTitle;

    if (selectors) {
      // Use platform-specific selectors for better extraction
      log('info', `Using ${platform} content selector: ${selectors.content}`);
      try {
        html = await runCommand('agent-browser', ['get', 'html', selectors.content]);
        html = '<html><body>' + html + '</body></html>';
        if (selectors.title) {
          pageTitle = (await runCommand('agent-browser', ['get', 'text', selectors.title])).trim();
        }
      } catch {
        log('warn', 'Platform selector failed, falling back to body');
        html = await runCommand('agent-browser', ['get', 'html', 'body']);
      }
    } else {
      html = await runCommand('agent-browser', ['get', 'html', 'body']);
    }

    // Always grab plain text as fallback
    plainText = await runCommand('agent-browser', ['get', 'text', 'body']);

    // Close browser
    await runCommand('agent-browser', ['close']);

    if ((!html || html.length < 100) && plainText.length < 100) {
      throw new Error('Content too short');
    }

    // Try converting HTML to Markdown via defuddle
    try {
      log('info', 'Converting HTML to Markdown via defuddle...');
      const { markdown, title } = await htmlToMarkdown(html);

      if (markdown && markdown.length >= 50) {
        log('success', 'agent-browser + defuddle succeeded!');
        return { method: 'agent-browser', content: markdown, title: pageTitle || title };
      }
    } catch (e) {
      log('warn', `defuddle failed: ${e.message}, falling back to plain text`);
    }

    // Fallback: use plain text
    log('success', 'agent-browser succeeded (plain text fallback)');
    return { method: 'agent-browser', content: plainText, title: pageTitle };
  } catch (err) {
    log('warn', `agent-browser failed: ${err.message}`);
    try { await runCommand('agent-browser', ['close']); } catch {}
    return null;
  }
}

// Format output
function formatOutput(url, result) {
  // Title: prefer metadata title, then extract from content
  const title = result.title || (result.content.match(/^#\s+(.+)$/m) || [])[1] || '';

  const lines = [];
  if (title) lines.push(`# ${title}`, '');
  lines.push('## Source', `[Original URL](${url})`, '', `*Fetched via: ${result.method}*`, '', '## Content', '');
  lines.push(result.content);
  lines.push('', '---', `*Fetched via ${result.method}*`);

  return lines.join('\n');
}

// Main fetch function with platform-aware strategy
async function fetchLink(url) {
  const platform = detectPlatform(url);
  log('info', `Detected platform: ${platform}`);

  let result = null;

  switch (platform) {
    case 'twitter':
      log('info', 'Twitter strategy: Jina Reader');
      result = await fetchWithJina(url);
      if (!result) result = await fetchWithBrowser(url);
      break;

    case 'wechat':
      log('info', 'WeChat strategy: agent-browser → Jina Reader');
      result = await fetchWithBrowser(url);
      if (!result) result = await fetchWithJina(url);
      break;

    default:
      log('info', 'General strategy: Jina Reader → agent-browser');
      result = await fetchWithJina(url);
      if (!result) result = await fetchWithBrowser(url);
      break;
  }

  if (!result) {
    log('error', 'All methods failed to fetch content');
    process.exit(1);
  }

  return formatOutput(url, result);
}

// CLI interface
async function main() {
  const url = process.argv[2];

  if (!url) {
    console.error('Usage: fetch-link.js <url>');
    console.error('');
    console.error('Examples:');
    console.error('  fetch-link.js https://x.com/user/status/123');
    console.error('  fetch-link.js https://mp.weixin.qq.com/s/xxx');
    console.error('  fetch-link.js https://example.com/article');
    process.exit(1);
  }

  // Validate URL
  try {
    new URL(url);
  } catch {
    log('error', 'Invalid URL provided');
    process.exit(1);
  }

  const output = await fetchLink(url);
  console.log(output);
}

// Export for use as a module
module.exports = { fetchLink, detectPlatform };

// Run if called directly
if (require.main === module) {
  main().catch(err => {
    log('error', err.message);
    process.exit(1);
  });
}
