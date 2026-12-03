import nodemailer from 'nodemailer';
import { db } from '../db.js';

function getGmailCredentials() {
  const user = (process.env.GMAIL_USER || '').trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  return {
    user,
    pass,
    configured: Boolean(user && pass)
  };
}

function createGmailTransporter() {
  const { user, pass, configured } = getGmailCredentials();
  if (!configured) {
    throw new Error('GMAIL_USER atau GMAIL_APP_PASSWORD belum dikonfigurasi di server/Vercel.');
  }
  return {
    sender: user,
    transporter: nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass }
    })
  };
}

export const alertService = {
  async getSettings() {
    let settings = await db.get('SELECT * FROM alert_settings WHERE id = 1');
    if (!settings) {
      await db.run('INSERT OR IGNORE INTO alert_settings (id, min_green_bean_kg, whatsapp_number, alert_email, enable_browser_push) VALUES (1, 5.0, "", "", 1)');
      settings = await db.get('SELECT * FROM alert_settings WHERE id = 1');
    }
    const gmail = getGmailCredentials();
    return {
      ...settings,
      email_configured: gmail.configured,
      sender_email: gmail.user
    };
  },

  async updateSettings({ min_green_bean_kg, whatsapp_number, alert_email, enable_browser_push }) {
    await this.getSettings();
    min_green_bean_kg = parseFloat(min_green_bean_kg) || 5.0;
    whatsapp_number = (whatsapp_number || '').trim();
    alert_email = (alert_email || '').trim();
    enable_browser_push = enable_browser_push ? 1 : 0;

    await db.run(`
      UPDATE alert_settings
      SET min_green_bean_kg = ?, whatsapp_number = ?, alert_email = ?, enable_browser_push = ?, updated_at = datetime('now', 'localtime')
      WHERE id = 1
    `, [min_green_bean_kg, whatsapp_number, alert_email, enable_browser_push]);

    const thresholdGram = min_green_bean_kg * 1000;
    await db.run('UPDATE raw_beans SET low_stock_alert_sent = 0 WHERE stok_gram > ?', [thresholdGram]);

    return await this.getSettings();
  },

  async sendLowStockEmail({ bean, settings }) {
    const gmail = getGmailCredentials();
    const to = (settings.alert_email || '').trim() || gmail.user;

    if (!gmail.configured) {
      return {
        triggered: true,
        sent: false,
        reason: 'GMAIL_USER atau GMAIL_APP_PASSWORD belum diset di environment server/Vercel.'
      };
    }
    if (!to) {
      return {
        triggered: true,
        sent: false,
        reason: 'Email penerima peringatan belum diisi di Pengaturan Alert.'
      };
    }

    const stokKg = (bean.stok_gram / 1000).toFixed(2);
    const minKg = settings.min_green_bean_kg || 5.0;
    const { sender, transporter } = createGmailTransporter();

    const subject = `⚠️ Peringatan Stok Green Bean Menipis: ${bean.nama_kopi} (${stokKg} Kg)`;
    const text = [
      'PERINGATAN STOK GREEN BEAN ROASTERY',
      '',
      `Stok green bean berikut telah mencapai/di bawah batas minimum (${minKg} Kg):`,
      `- Nama Kopi : ${bean.nama_kopi}`,
      `- Jenis     : ${bean.jenis}`,
      `- Origin    : ${bean.origin || '-'}`,
      `- Sisa Stok : ${stokKg} Kg (${bean.stok_gram.toLocaleString('id-ID')} gram)`,
      '',
      'Mohon segera lakukan pembelian ulang ke supplier.'
    ].join('\n');

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #fecaca; border-radius: 12px; overflow: hidden;">
        <div style="background: #dc2626; color: #ffffff; padding: 16px 20px;">
          <h2 style="margin: 0; font-size: 18px;">⚠️ Peringatan Stok Green Bean Menipis</h2>
        </div>
        <div style="padding: 20px; background: #ffffff; color: #292524;">
          <p style="margin-top: 0;">Stok biji mentah berikut telah turun mencapai atau di bawah batas aman (<strong>${minKg} Kg</strong>):</p>
          <table style="width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 14px;">
            <tr><td style="padding: 6px 0; color: #78716c;">Nama Kopi</td><td style="padding: 6px 0; font-weight: bold;">${bean.nama_kopi}</td></tr>
            <tr><td style="padding: 6px 0; color: #78716c;">Jenis</td><td style="padding: 6px 0;">${bean.jenis}</td></tr>
            <tr><td style="padding: 6px 0; color: #78716c;">Origin</td><td style="padding: 6px 0;">${bean.origin || '-'}</td></tr>
            <tr><td style="padding: 6px 0; color: #78716c;">Sisa Stok</td><td style="padding: 6px 0; color: #dc2626; font-weight: bold; font-size: 16px;">${stokKg} Kg (${bean.stok_gram.toLocaleString('id-ID')} gr)</td></tr>
          </table>
          <p style="margin-bottom: 0; font-size: 13px; color: #57534e;">Mohon segera jadwalkan pemesanan ulang ke supplier agar produksi roasting tidak terhenti.</p>
        </div>
      </div>
    `;

    await transporter.sendMail({
      from: `"Ja'o Coffee Lab and Roastery" <${sender}>`,
      to,
      subject,
      text,
      html
    });

    return { triggered: true, sent: true, to };
  },

  async notifyIfLowStock(rawBeanId) {
    const bean = await db.get('SELECT * FROM raw_beans WHERE id = ?', [rawBeanId]);
    if (!bean) return { triggered: false };

    const settings = await this.getSettings();
    const thresholdGram = (parseFloat(settings.min_green_bean_kg) || 5.0) * 1000;

    if (bean.stok_gram > thresholdGram) {
      if (bean.low_stock_alert_sent) {
        await db.run('UPDATE raw_beans SET low_stock_alert_sent = 0 WHERE id = ?', [bean.id]);
      }
      return { triggered: false };
    }

    if (bean.low_stock_alert_sent) {
      return { triggered: false, already_alerted: true };
    }

    const result = await this.sendLowStockEmail({ bean, settings });
    if (result.sent) {
      await db.run('UPDATE raw_beans SET low_stock_alert_sent = 1 WHERE id = ?', [bean.id]);
    }
    return result;
  },

  async sendTestEmail() {
    const settings = await this.getSettings();
    const gmail = getGmailCredentials();
    const to = (settings.alert_email || '').trim() || gmail.user;

    if (!gmail.configured) {
      throw new Error('GMAIL_USER atau GMAIL_APP_PASSWORD belum diset di Environment Variables server/Vercel.');
    }
    if (!to) {
      throw new Error('Isi terlebih dahulu Email Penerima Peringatan lalu simpan.');
    }

    const { sender, transporter } = createGmailTransporter();
    await transporter.sendMail({
      from: `"Ja'o Coffee Lab and Roastery" <${sender}>`,
      to,
      subject: "✅ Tes Notifikasi Email Ja'o Coffee Lab and Roastery",
      text: `Halo! Koneksi Gmail otomatis berhasil.\nBatas minimum green bean saat ini: ${settings.min_green_bean_kg} Kg.`
    });

    return { success: true, to };
  },

  async checkDueReceivables() {
    const rows = await db.query(`
      SELECT * FROM direct_sales
      WHERE metode_bayar = 'Piutang' AND status_bayar = 'BELUM_LUNAS'
      ORDER BY jatuh_tempo ASC, id ASC
    `);

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayMs = new Date(todayStr + 'T00:00:00').getTime();

    const formatted = rows.map(r => {
      const dueStr = (r.jatuh_tempo || '').slice(0, 10);
      const dueMs = dueStr ? new Date(dueStr + 'T00:00:00').getTime() : todayMs;
      const daysDiff = Math.round((dueMs - todayMs) / 86400000);
      let status_jatuh_tempo = 'UPCOMING';
      if (daysDiff < 0) status_jatuh_tempo = 'OVERDUE';
      else if (daysDiff === 0) status_jatuh_tempo = 'DUE_TODAY';
      else if (daysDiff <= 3) status_jatuh_tempo = 'DUE_SOON';

      return {
        ...r,
        days_diff: daysDiff,
        status_jatuh_tempo
      };
    });

    const dueAlerts = formatted.filter(r => r.days_diff <= 3);
    return {
      all_unpaid: formatted,
      due_alerts: dueAlerts,
      due_count: dueAlerts.length,
      total_unpaid_rp: formatted.reduce((acc, r) => acc + (r.total_harga || 0), 0)
    };
  },

  async notifyDueReceivablesEmail() {
    const gmail = getGmailCredentials();
    if (!gmail.configured) return { triggered: false, reason: 'Gmail belum dikonfigurasi' };

    const settings = await this.getSettings();
    const to = (settings.alert_email || '').trim() || gmail.user;
    if (!to) return { triggered: false, reason: 'Email penerima belum diisi' };

    const { due_alerts } = await this.checkDueReceivables();
    const pendingNotify = due_alerts.filter(r => !r.piutang_alert_sent);
    if (pendingNotify.length === 0) return { triggered: false };

    const { sender, transporter } = createGmailTransporter();
    const lines = pendingNotify.map((r, i) => {
      const statusText = r.days_diff < 0
        ? `TERLAMBAT ${Math.abs(r.days_diff)} hari`
        : (r.days_diff === 0 ? 'JATUH TEMPO HARI INI' : `H-${r.days_diff}`);
      return `${i + 1}. ${r.invoice_no} | ${r.nama_customer} | ${r.nama_produk} (${r.qty_pcs} pcs) | Rp ${(r.total_harga || 0).toLocaleString('id-ID')} | Tempo: ${r.jatuh_tempo} (${statusText})`;
    });

    await transporter.sendMail({
      from: `"Ja'o Coffee Lab and Roastery" <${sender}>`,
      to,
      subject: `⏰ Pengingat Piutang Jatuh Tempo (${pendingNotify.length} Nota)`,
      text: `PENGINGAT PIUTANG - JA'O COFFEE LAB AND ROASTERY\n\nBerikut daftar nota piutang yang sudah/mendekati jatuh tempo:\n\n${lines.join('\n')}\n\nSegera lakukan penagihan atau tandai lunas di menu Penjualan.`
    });

    for (const item of pendingNotify) {
      await db.run('UPDATE direct_sales SET piutang_alert_sent = 1 WHERE id = ?', [item.id]);
    }

    return { triggered: true, sent: true, count: pendingNotify.length, to };
  },

  async checkLowStock() {
    const settings = await this.getSettings();
    const thresholdGram = (settings.min_green_bean_kg || 5.0) * 1000;

    const lowBeans = await db.query(`
      SELECT * FROM raw_beans
      WHERE stok_gram <= ?
      ORDER BY stok_gram ASC
    `, [thresholdGram]);

    const formatted = lowBeans.map(b => ({
      id: b.id,
      nama_kopi: b.nama_kopi,
      jenis: b.jenis,
      origin: b.origin,
      stok_gram: b.stok_gram,
      stok_kg: parseFloat((b.stok_gram / 1000).toFixed(2)),
      threshold_kg: settings.min_green_bean_kg
    }));

    const receivables = await this.checkDueReceivables();
    if (receivables.due_alerts.some(r => !r.piutang_alert_sent)) {
      this.notifyDueReceivablesEmail().catch(err => console.error('Due receivables email error:', err.message));
    }

    const totalAlertCount = formatted.length + receivables.due_count;

    return {
      settings,
      count: totalAlertCount,
      low_bean_count: formatted.length,
      has_alert: formatted.length > 0,
      has_any_alert: totalAlertCount > 0,
      low_beans: formatted,
      due_receivables: receivables.due_alerts,
      all_unpaid_receivables: receivables.all_unpaid,
      due_receivable_count: receivables.due_count,
      total_unpaid_receivable_rp: receivables.total_unpaid_rp
    };
  }
};
