// 入骨短剧 模块 1.0.0  (airugutv.com)
const BASE = "https://airugutv.com";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36";

const CATS = [
  { id: "E99999E", name: "18+短剧" },
  { id: "b99999E", name: "追剧馆" },
  { id: "d99999E", name: "国风热剧" },
  { id: "n99999E", name: "异域剧场" },
  { id: "299999E", name: "幻影漫剧" },
  { id: "i99999E", name: "次元世界" },
  { id: "599999E", name: "日韩新番" },
  { id: "a99999E", name: "欧美动画" },
  { id: "h99999E", name: "光影世界" },
  { id: "I99999E", name: "燃血战场" },
  { id: "C99999E", name: "心动时刻" },
  { id: "Y99999E", name: "热播剧场" },
  { id: "q99999E", name: "华语剧场" },
];

function baseHeaders(referer) {
  return {
    "User-Agent": UA,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    Referer: referer || BASE + "/",
  };
}

function abs(u) {
  const s = String(u || "").trim();
  if (!s) return "";
  if (s.startsWith("//")) return "https:" + s;
  if (/^https?:/i.test(s)) return s;
  if (s.startsWith("/")) return BASE + s;
  return BASE + "/" + s;
}

function unesc(s) {
  return String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getHtml(path) {
  const url = abs(path);
  const res = host.fetch({
    url: url,
    method: "GET",
    headers: baseHeaders(BASE + "/"),
    timeoutMs: 15000,
    anyStatus: true,
    followRedirects: true,
    limit: 4 * 1024 * 1024,
  });
  if (!res) throw new Error("无响应");
  if (res.blocked) throw new Error("被拦截");
  if (res.status === 404) throw new Error("页面不存在");
  if (res.status >= 400) throw new Error("HTTP " + res.status);
  const body = String(res.body || "");
  if (!body) throw new Error("内容为空");
  return body;
}

function parseList(html) {
  const items = [];
  const seen = {};

  // 以 module-poster-item 整块解析
  const blockRe = /<a[^>]+href=["'](\/detail\/([^"']+)\.html)["'][^>]*class=["'][^"']*module-poster-item[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
  let block;
  while ((block = blockRe.exec(html))) {
    const sourceId = block[2];
    if (seen[sourceId]) continue;
    seen[sourceId] = 1;

    const chunk = block[0];
    let title = "";
    const titleM =
      chunk.match(/title=["']([^"']+)["']/i) ||
      chunk.match(/module-poster-item-title[^>]*>([\s\S]{1,80}?)<\/div>/i) ||
      chunk.match(/alt=["']([^"']+)["']/i);
    if (titleM) title = unesc(titleM[1]);

    let cover = "";
    const coverM =
      chunk.match(/(https?:\/\/vods3\.[^"'\s]+\/cover\.webp)/i) ||
      chunk.match(/<img[^>]*(?:src|data-src|data-original)=["']([^"']+)["']/i);
    if (coverM) {
      const c = coverM[1];
      if (!/alicdn|gif\?|kwimgs|fleamarket|onekeypro|aliexpress|monkey\.|cszpra/i.test(c)) {
        cover = abs(c);
      }
    }

    if (!title) title = sourceId;

    items.push({
      id: host.dramaId(sourceId),
      source: host.source,
      sourceId: sourceId,
      title: title,
      name: title,
      cover: cover,
      coverUrl: cover,
      totalEpisode: 1,
    });
  }

  // 备用
  if (items.length === 0) {
    const re2 = /href=["']\/detail\/([^"']+)\.html["'][^>]*title=["']([^"']+)["']/gi;
    let m;
    while ((m = re2.exec(html))) {
      const sourceId = m[1];
      if (seen[sourceId]) continue;
      seen[sourceId] = 1;
      items.push({
        id: host.dramaId(sourceId),
        source: host.source,
        sourceId: sourceId,
        title: unesc(m[2]),
        name: unesc(m[2]),
        totalEpisode: 1,
      });
    }
  }
  return items;
}

function parseDetail(html, sourceId) {
  let title = "";
  let cover = "";
  let intro = "";
  const tm = html.match(/<title>([^<]+)/i);
  if (tm) title = unesc(tm[1].replace(/[-_|].*$/, "").replace(/全集.*$/, "").trim());

  const coverMatch =
    html.match(/(https?:\/\/vods3\.[^"'\s]+\/cover\.webp)/i) ||
    html.match(/vod_pic["']?\s*:\s*["']([^"']+)/i) ||
    html.match(/"vod_pic"\s*:\s*"([^"]+)"/i);
  if (coverMatch) {
    cover = abs(coverMatch[1].replace(/\\\//g, "/"));
  }

  const im =
    html.match(/module-info-introduction[^>]*>([\s\S]{10,800}?)<\//i) ||
    html.match(/vod_content[^>]*>([\s\S]{10,600}?)<\//i);
  if (im) intro = unesc(im[1]);

  const chapters = [];
  const seen = {};
  const re = /href=["'](\/play\/([^/]+)\/(\d+)\/(\d+)\.html)["'][^>]*>([\s\S]{0,40}?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const sid = m[2];
    if (sid !== sourceId) continue;
    const nid = m[4];
    if (seen[nid]) continue;
    seen[nid] = 1;
    const epTitle = unesc(m[5]) || ("第" + nid + "集");
    chapters.push({
      id: host.chapterId(sourceId, nid),
      source: host.source,
      title: epTitle,
      currentEpisode: Number(nid) || 1,
      key: nid,
    });
  }
  chapters.sort((a, b) => (a.currentEpisode || 0) - (b.currentEpisode || 0));

  if (chapters.length === 0) {
    chapters.push({
      id: host.chapterId(sourceId, "1"),
      source: host.source,
      title: "第1集",
      currentEpisode: 1,
      key: "1",
    });
  }

  return {
    drama: {
      id: host.dramaId(sourceId),
      source: host.source,
      sourceId: sourceId,
      title: title || sourceId,
      name: title || sourceId,
      cover: cover,
      coverUrl: cover,
      intro: intro,
      desc: intro,
      totalEpisode: chapters.length,
    },
    chapters: chapters,
  };
}

function extractPlayUrl(html) {
  const idx = html.indexOf("player_aaaa");
  if (idx >= 0) {
    const part = html.slice(idx, idx + 1200);
    const um = part.match(/"url"\s*:\s*"([^"]+)"/);
    if (um) {
      let u = um[1].replace(/\\\//g, "/");
      if (u && (u.indexOf("m3u8") >= 0 || u.indexOf("mp4") >= 0 || /^https?:/i.test(u))) {
        return u;
      }
    }
  }
  const m2 = html.match(/["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/i);
  if (m2) return m2[1];
  const m3 = html.match(/["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i);
  if (m3) return m3[1];
  return "";
}

module.exports = {
  categories() {
    return CATS;
  },

  validCategory(category) {
    if (!category) return true;
    return CATS.some((c) => c.id === category);
  },

  catalogPage(page, category) {
    const cat = category || "E99999E";
    if (!this.validCategory(cat)) {
      throw new Error("没有分类 " + cat);
    }
    const path = page > 1 ? "/type/" + cat + "-" + page + ".html" : "/type/" + cat + ".html";
    let html;
    try {
      html = getHtml(path);
    } catch (e) {
      if (page > 1) return { items: [], hasMore: false };
      throw e;
    }
    const items = parseList(html);
    const hasMore = page < 5 && items.length >= 20;
    return { items: items, hasMore: hasMore };
  },

  search(page, query) {
    const q = String(query || "").trim();
    if (!q) return { items: [], hasMore: false };
    const path = "/vod/search/wd/" + encodeURIComponent(q) + ".html";
    const html = getHtml(path);
    const items = parseList(html);
    return { items: items, hasMore: false };
  },

  detail(sourceId) {
    const id = String(sourceId || "").trim();
    if (!id) throw new Error("剧集 ID 为空");
    const html = getHtml("/detail/" + id + ".html");
    return parseDetail(html, id);
  },

  resolveMedia(task) {
    let sourceId = "";
    let key = "1";

    if (task && task.chapter) {
      if (task.chapter.key) key = String(task.chapter.key);
      else if (task.chapter.currentEpisode != null) key = String(task.chapter.currentEpisode);
      const cid = String(task.chapter.id || "");
      const parts = cid.split(":");
      if (parts.length >= 3) {
        sourceId = parts[1];
        if (!task.chapter.key && !task.chapter.currentEpisode) key = parts[2] || "1";
      }
    }

    if (!sourceId && task && task.dramaId) {
      const dparts = String(task.dramaId).split(":");
      if (dparts.length >= 2) sourceId = dparts[1];
    }
    if (!sourceId && task && task.sourceId) sourceId = String(task.sourceId);
    if (task && task.index != null && key === "1") key = String(task.index);

    sourceId = String(sourceId || "").trim();
    key = String(key || "1").trim() || "1";

    if (!sourceId) throw new Error("播放信息无效，缺少剧集 ID");

    const path = "/play/" + sourceId + "/1/" + key + ".html";
    let html;
    try {
      html = getHtml(path);
    } catch (e) {
      try {
        html = getHtml("/play/" + sourceId + "/2/" + key + ".html");
      } catch (e2) {
        throw e;
      }
    }
    let url = extractPlayUrl(html);
    if (!url) throw new Error("未找到播放地址（" + path + "）");

    // 处理相对路径 m3u8
    if (/\.m3u8/i.test(url)) {
      try {
        const m3uRes = host.fetch({
          url: url,
          method: "GET",
          headers: {
            "User-Agent": UA,
            Referer: BASE + "/",
            Accept: "*/*",
          },
          timeoutMs: 10000,
          anyStatus: true,
          followRedirects: true,
          limit: 512 * 1024,
        });
        let playlist = String((m3uRes && m3uRes.body) || "");
        if (playlist && playlist.indexOf("#EXTM3U") >= 0) {
          const origin = url.match(/^(https?:\/\/[^\/]+)/i);
          const originStr = origin ? origin[1] : "";
          if (originStr) {
            playlist = playlist.replace(/^(\/short\/[^\s]+)$/gm, function (match) {
              return originStr + match;
            });
          }
          const media = {
            url: url,
            playlist: playlist,
            referer: BASE + "/",
          };
          try {
            return host.prepareWebMedia(media, "入骨短剧");
          } catch (e1) {
            return host.finishMedia ? host.finishMedia(media) : media;
          }
        }
      } catch (e) {}
    }

    const media = {
      url: url,
      referer: BASE + "/",
    };
    try {
      return host.prepareWebMedia(media, "入骨短剧");
    } catch (e) {
      return host.finishMedia ? host.finishMedia(media) : media;
    }
  },
};
