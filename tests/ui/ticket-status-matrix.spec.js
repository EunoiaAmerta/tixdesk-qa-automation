// TC-FE-013 dan TC-FE-016/017 — matriks transisi status & penguncian chat.
//
// Diuji langsung pada modul aturan frontend (src/constants/ticketStatus.js) karena
// logika inilah yang menentukan tombol mana yang muncul. Lebih stabil daripada
// mengklik dropdown di DOM, dan langsung menunjuk sumber kebenarannya.
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');

const FRONTEND_DIR = process.env.FRONTEND_DIR || path.join(__dirname, '..', '..', '..', 'tixdesk-frontend');
const MODULE_PATH = path.join(FRONTEND_DIR, 'src', 'constants', 'ticketStatus.js');

async function loadStatusModule() {
  return import(pathToFileURL(MODULE_PATH).href);
}

const labels = (options) => options.map((option) => option.label);

test.describe('Aturan status tiket (modul frontend)', () => {
  test.beforeAll(async () => {
    const fs = require('fs');
    test.skip(!fs.existsSync(MODULE_PATH), `Modul frontend tidak ditemukan di ${MODULE_PATH}`);
  });

  test('TC-FE-012 tiket Resolved menawarkan Close sebagai langkah akhir', async () => {
    const { getStatusDropdownOptions } = await loadStatusModule();
    expect(labels(getStatusDropdownOptions('Resolved'))).toContain('Closed');
  });

  test('tiket Pending hanya menawarkan Resume', async () => {
    const { getStatusDropdownOptions } = await loadStatusModule();
    expect(labels(getStatusDropdownOptions('Pending'))).toEqual(['Resume']);
  });

  test.fail(
    'TC-FE-013 [temuan] tiket Open tidak boleh menawarkan Resolved/Closed',
    async () => {
      const { getStatusDropdownOptions } = await loadStatusModule();
      const options = labels(getStatusDropdownOptions('Open'));

      // Backend menolak Open → Resolved (TC-BE-005), tetapi dropdown frontend tetap
      // menampilkan opsi tersebut. UI dan FSM backend belum sepakat.
      expect(options).not.toContain('Resolved');
      expect(options).not.toContain('Closed');
    },
  );

  test('TC-FE-016 & TC-FE-017 chat terkunci pada Resolved dan Closed', async () => {
    const { isChatLockedStatus } = await loadStatusModule();

    expect(isChatLockedStatus('Resolved'), 'Resolved harus read-only').toBe(true);
    expect(isChatLockedStatus('Closed'), 'Closed harus read-only').toBe(true);
    expect(isChatLockedStatus('Open'), 'Open masih bisa dibalas').toBe(false);
    expect(isChatLockedStatus('In Progress'), 'In Progress masih bisa dibalas').toBe(false);
    expect(isChatLockedStatus('Pending'), 'Pending masih bisa dibalas').toBe(false);
  });
});
