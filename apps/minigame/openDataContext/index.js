/**
 * 《箭弦清音 · ArrowChime》微信小游戏好友排行榜开放数据域（Open Data Context）
 * 读取 wx.getFriendCloudStorage(['arrowchime_score']) 并在 sharedCanvas 上绘制清晰优雅的好友闯关排行！
 */

const sharedCanvas = typeof wx !== 'undefined' && wx.getSharedCanvas ? wx.getSharedCanvas() : null;
const ctx = sharedCanvas ? sharedCanvas.getContext('2d') : null;

function drawFriendsBoard(list = []) {
  if (!sharedCanvas || !ctx) return;
  const W = sharedCanvas.width || 600;
  const H = sharedCanvas.height || 520;
  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('🏆 微信好友清音榜', 24, 38);

  if (!list.length) {
    ctx.fillStyle = '#64748B';
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暂无好友成绩，快转发邀请好友同题 PK 吧！', W * 0.5, H * 0.48);
    return;
  }

  const parsed = list
    .map((u) => {
      const kv = (u.KVDataList || []).find((k) => k.key === 'arrowchime_score');
      let score = 0;
      try {
        const obj = kv ? JSON.parse(kv.value) : null;
        score = obj ? Number(obj.cleared || obj.wxgame?.score || 0) : Number(kv?.value || 0);
      } catch {
        score = Number(kv?.value || 0);
      }
      return { name: u.nickname || '清音旅人', score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  parsed.forEach((item, idx) => {
    const y = 84 + idx * 52;
    ctx.fillStyle = idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF';
    ctx.fillRect(16, y - 20, W - 32, 44);
    ctx.fillStyle = idx < 3 ? '#F59E0B' : '#64748B';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(idx + 1), 44, y + 2);

    ctx.fillStyle = '#1E293B';
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(item.name.slice(0, 10), 76, y + 2);

    ctx.fillStyle = '#2563EB';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`已通 ${item.score} 关`, W - 28, y + 2);
  });
}

if (typeof wx !== 'undefined' && typeof wx.onMessage === 'function') {
  wx.onMessage((msg) => {
    if (msg && msg.type === 'show_friend_rank' && typeof wx.getFriendCloudStorage === 'function') {
      wx.getFriendCloudStorage({
        keyList: ['arrowchime_score'],
        success: (res) => drawFriendsBoard(res.data || []),
        fail: () => drawFriendsBoard([]),
      });
    }
  });
}
