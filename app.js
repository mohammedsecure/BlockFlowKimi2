// Block Flow PWA - Main Application Logic
class BlockFlowApp {
  constructor() {
    this.currentDate = new Date();
    this.data = this.loadData();
    this.isWindows = this.detectWindows();
    this.init();
  }

  detectWindows() {
    return window.innerWidth > 768;
  }

  init() {
    this.setupServiceWorker();
    this.setupNavigation();
    this.setupNotifications();
    this.detectPlatform();
    this.autoSave();
  }

  setupServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then(registration => console.log('SW registered'))
        .catch(error => console.log('SW registration failed'));
    }
  }

  detectPlatform() {
    const navContainer = document.querySelector('.nav-container');
    if (this.isWindows && navContainer) {
      navContainer.classList.add('windows');
    }
  }

  setupNavigation() {
    const navTabs = document.querySelectorAll('.nav-tab');
    navTabs.forEach(tab => {
      tab.addEventListener('click', (e) => {
        e.preventDefault();
        const href = tab.getAttribute('href');
        if (href && href !== '#') {
          window.location.href = href;
        }
      });
    });
  }

  loadData() {
    const stored = localStorage.getItem('blockflow-data');
    return stored ? JSON.parse(stored) : {
      materials: {
        cementBags: 0,
        lastQuarryDate: null,
        lastStoneDate: null,
        gensetHoursSinceDiesel: 0,
        gensetHoursSinceOil: 0
      },
      days: {},
      settings: {
        palletSizes: {
          '4in': 14,
          '6in': 10,
          '8in': 8
        }
      }
    };
  }

  saveData() {
    localStorage.setItem('blockflow-data', JSON.stringify(this.data));
    this.showNotification('تم الحفظ بنجاح');
  }

  autoSave() {
    setInterval(() => {
      this.saveData();
    }, 3600000); // Save every hour
  }

  getTodayKey() {
    return this.formatDateKey(this.currentDate);
  }

  formatDateKey(date) {
    return date.toISOString().split('T')[0];
  }

  formatDisplayDate(date) {
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    return date.toLocaleDateString('ar-SA', options);
  }

  getGensetHoursColor(hours) {
    if (hours <= 50) return 'low';
    if (hours <= 150) return 'medium';
    return 'high';
  }

  showNotification(message, type = 'success') {
    const notification = document.createElement('div');
    notification.className = `notification ${type} show`;
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
      notification.remove();
    }, 3000);
  }

  setupNotifications() {
    // Check for end day reminder at 9 PM
    setInterval(() => {
      const now = new Date();
      if (now.getHours() === 21 && now.getMinutes() === 0) {
        const todayKey = this.getTodayKey();
        if (!this.data.days[todayKey] || !this.data.days[todayKey].isClosed) {
          this.showEndDayReminder();
        }
      }
    }, 60000);
  }

  showEndDayReminder() {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('تذكير: إغلاق اليوم', {
        body: 'لم تقم بإغلاق اليوم بعد. الرجاء الضغط على "End Day"',
        icon: '/icons/icon-192.png'
      });
    }
  }

  // Export/Import Functions
  exportData(startDate, endDate, format) {
    const exportData = {};
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const key = this.formatDateKey(d);
      if (this.data.days[key]) {
        exportData[key] = this.data.days[key];
      }
    }
    
    const filename = `BlockFlow_${startDate}_to_${endDate}`;
    
    if (format === 'json') {
      this.downloadJSON(exportData, filename);
    } else if (format === 'csv') {
      this.downloadCSV(exportData, filename);
    }
  }

  downloadJSON(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  downloadCSV(data, filename) {
    let csv = 'التاريخ,الإسمنت المتبقي,الإسمنت المستخدم,الإسمنت المشترى,الرمل,الأحجار,المازوت,ساعات المولدة,حجم البلوك,الكمية\n';
    
    Object.keys(data).forEach(date => {
      const day = data[date];
      csv += `${date},${day.cementRemain || 0},${day.cementUsed || 0},${day.cementBought || 0},${day.quarryTrucks || 0},${day.stoneTrucks || 0},${day.dieselLiters || 0},${day.gensetHours || 0},${day.blockSize || ''},${day.blockQuantity || 0}\n`;
    });
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  importData(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const importedData = JSON.parse(e.target.result);
        this.mergeImportedData(importedData);
      } catch (error) {
        this.showNotification('خطأ في قراءة الملف', 'error');
      }
    };
    reader.readAsText(file);
  }

  mergeImportedData(importedData) {
    let conflictCount = 0;
    
    Object.keys(importedData).forEach(dateKey => {
      const importedDay = importedData[dateKey];
      const existingDay = this.data.days[dateKey];
      
      if (existingDay && this.hasData(existingDay) && this.hasData(importedDay)) {
        if (!this.areDaysEqual(existingDay, importedDay)) {
          conflictCount++;
          // Show conflict resolution modal
          this.showConflictModal(dateKey, existingDay, importedDay);
        }
      } else if (this.hasData(importedDay)) {
        this.data.days[dateKey] = importedDay;
      }
    });
    
    if (conflictCount === 0) {
      this.saveData();
      this.showNotification('تم الاستيراد بنجاح');
    }
  }

  hasData(day) {
    return day && (
      day.cementUsed > 0 ||
      day.cementBought > 0 ||
      day.quarryTrucks > 0 ||
      day.stoneTrucks > 0 ||
      day.dieselLiters > 0 ||
      day.gensetHours > 0 ||
      day.blockQuantity > 0
    );
  }

  areDaysEqual(day1, day2) {
    return JSON.stringify(day1) === JSON.stringify(day2);
  }

  showConflictModal(dateKey, existingDay, importedDay) {
    // Implementation for conflict resolution modal
    console.log(`Conflict detected for ${dateKey}`);
  }

  // Print Functions
  generatePrintTable(month, year) {
    const tableData = [];
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month, day);
      const dateKey = this.formatDateKey(date);
      const dayData = this.data.days[dateKey] || {};
      
      tableData.push({
        date: date.toLocaleDateString('ar-SA'),
        cementRemain: dayData.cementRemain || 0,
        cementUsed: dayData.cementUsed || 0,
        cementBought: dayData.cementBought || 0,
        quarryTrucks: dayData.quarryTrucks || 0,
        stoneTrucks: dayData.stoneTrucks || 0,
        diesel: dayData.dieselLiters ? `جديد ${dayData.dieselLiters} لتر` : `${dayData.gensetHours || 0} ساعة`,
        gensetHours: dayData.gensetHours || 0,
        blocks: dayData.blockSize ? `${dayData.blockSize}/${dayData.blockQuantity || 0}` : ''
      });
    }
    
    return tableData;
  }
}

// Block Calculator Class
class BlockCalculator {
  constructor() {
    this.totalSum = 0;
    this.blockSize = '4in';
    this.blockType = 'Good';
    this.palletSizes = { '4in': 14, '6in': 10, '8in': 8 };
    this.history = [];
  }

  setBlockSize(size) {
    this.blockSize = size;
  }

  setBlockType(type) {
    this.blockType = type;
  }

  addNumber(num) {
    this.totalSum += parseFloat(num) || 0;
    this.history.push(parseFloat(num) || 0);
    return this.totalSum;
  }

  undo() {
    if (this.history.length > 0) {
      const last = this.history.pop();
      this.totalSum -= last;
    }
    return this.totalSum;
  }

  restart() {
    this.totalSum = 0;
    this.history = [];
  }

  calculateBlocks(palletCount) {
    const palletSize = this.palletSizes[this.blockSize];
    const totalBlocks = palletSize * palletCount;
    const goodBlocks = this.blockType === 'Good' ? this.totalSum : totalBlocks - this.totalSum;
    const badBlocks = this.blockType === 'Bad' ? this.totalSum : totalBlocks - this.totalSum;
    
    return {
      total: totalBlocks,
      good: Math.max(0, goodBlocks),
      bad: Math.max(0, badBlocks)
    };
  }
}

// Initialize App
let app;
let calculator;

document.addEventListener('DOMContentLoaded', () => {
  app = new BlockFlowApp();
  calculator = new BlockCalculator();
  
  // Request notification permission
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
});