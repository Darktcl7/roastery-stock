import { db } from '../db.js';

export const alertService = {
  async getSettings() {
    let settings = await db.get('SELECT * FROM alert_settings WHERE id = 1');
    if (!settings) {
      await db.run('INSERT OR IGNORE INTO alert_settings (id, min_green_bean_kg, whatsapp_number, alert_email, enable_browser_push) VALUES (1, 5.0, "", "", 1)');
      settings = await db.get('SELECT * FROM alert_settings WHERE id = 1');
    }
    return settings;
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

    return await this.getSettings();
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

    return {
      settings,
      count: formatted.length,
      has_alert: formatted.length > 0,
      low_beans: formatted
    };
  }
};
