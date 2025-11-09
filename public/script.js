function navigate(page) {
  if (page === 'dashboard') window.location.href = 'dashboard.html';
  if (page === 'lessons') window.location.href = 'lessons.html';
  if (page === 'patterns') window.location.href = 'patterns.html';
}

// ------------------- DASHBOARD -------------------
const investmentList = document.getElementById('investment-list');
const nameInput = document.getElementById('investment-name');
const amountInput = document.getElementById('investment-amount');

// ------------------- LESSONS -------------------
const lessonsList = document.getElementById('lessons-list');
const titleInput = document.getElementById('lesson-title');
const contentInput = document.getElementById('lesson-content');

// ------------------- PATTERNS -------------------
let patternsChartObj = null;
const filterSelect = document.getElementById('filter-investment');
const startDateInput = document.getElementById('start-date');
const endDateInput = document.getElementById('end-date');

// ------------------- DASHBOARD FUNCTIONS -------------------
async function loadInvestments() {
  if (!investmentList) return;
  investmentList.innerHTML = '';
  try {
    const res = await fetch('/investments');
    const data = await res.json();
    data.forEach(inv => {
      const li = document.createElement('li');
      li.textContent = `${inv.name}: $${inv.amount}`;
      investmentList.appendChild(li);
    });
    updateFilterOptions(data);
  } catch (err) {
    console.error('Error loading investments:', err);
  }
}

async function addInvestment() {
  if (!nameInput || !amountInput) return;
  const name = nameInput.value;
  const amount = amountInput.value;
  if (!name || !amount) return;

  try {
    await fetch('/investments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, amount })
    });
    loadInvestments();
    loadPatternChart();
    nameInput.value = '';
    amountInput.value = '';
  } catch (err) {
    console.error('Error adding investment:', err);
  }
}

// ------------------- LESSONS FUNCTIONS -------------------
async function loadLessons() {
  if (!lessonsList) return;
  lessonsList.innerHTML = '';
  try {
    const res = await fetch('/lessons');
    const data = await res.json();
    data.forEach(lesson => displayLesson(lesson, false));
  } catch (err) {
    console.error('Error loading lessons:', err);
  }
}

function displayLesson(lesson, prepend = true) {
  const div = document.createElement('div');
  div.className = 'lesson-card';
  div.style.opacity = 0;
  div.innerHTML = `<h3>${lesson.title}</h3><p>${lesson.content}</p>`;
  if (prepend) lessonsList.prepend(div);
  else lessonsList.appendChild(div);
  setTimeout(() => { div.style.transition = 'opacity 0.4s'; div.style.opacity = 1; }, 50);
}

async function addLesson() {
  if (!titleInput || !contentInput) return;
  const title = titleInput.value;
  const content = contentInput.value;
  if (!title || !content) return;

  try {
    const res = await fetch('/lessons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, content })
    });
    const newLesson = await res.json();
    displayLesson(newLesson);
    titleInput.value = '';
    contentInput.value = '';
  } catch (err) {
    console.error('Error adding lesson:', err);
  }
}

// ------------------- PATTERNS FUNCTIONS -------------------
function updateFilterOptions(investments) {
  if (!filterSelect) return;
  const names = [...new Set(investments.map(i => i.name))];
  filterSelect.innerHTML = '<option value="all">All</option>';
  names.forEach(name => filterSelect.appendChild(new Option(name, name)));
}

async function loadPatternChart() {
  const canvas = document.getElementById('patternsChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  try {
    const res = await fetch('/investments');
    let investments = await res.json();

    // Filter by investment
    if (filterSelect && filterSelect.value !== 'all') {
      investments = investments.filter(inv => inv.name === filterSelect.value);
    }

    // Filter by date range
    const startDate = startDateInput?.value ? new Date(startDateInput.value) : null;
    const endDate = endDateInput?.value ? new Date(endDateInput.value) : null;
    if (startDate || endDate) {
      investments = investments.filter(inv => {
        const date = new Date(inv.date);
        return (!startDate || date >= startDate) && (!endDate || date <= endDate);
      });
    }

    // Unique investment names
    const investmentNames = [...new Set(investments.map(inv => inv.name))];

    // Prepare datasets for individual investments + moving averages
    const colors = ['#FF5733','#33C1FF','#33FF57','#F3FF33','#FF33D4','#8C33FF','#FF8C33'];
    const datasets = investmentNames.flatMap((name, idx) => {
      const invData = investments
        .filter(inv => inv.name === name)
        .sort((a,b) => new Date(a.date) - new Date(b.date));
      const data = invData.map(inv => inv.amount);

      // Simple 3-point moving average
      const movingAvg = data.map((val, i, arr) => i < 2 ? val : (arr[i]+arr[i-1]+arr[i-2])/3);

      return [
        {
          label: name,
          data,
          borderColor: colors[idx % colors.length],
          backgroundColor: colors[idx % colors.length] + '33',
          fill: true,
          tension: 0.4
        },
        {
          label: name + ' MA',
          data: movingAvg,
          borderColor: colors[idx % colors.length],
          borderDash: [5,5],
          fill: false,
          tension: 0.4
        }
      ];
    });

    // Prepare cumulative growth dataset
    const allDates = [...new Set(investments.map(inv => new Date(inv.date).toLocaleDateString()))]
      .sort((a,b) => new Date(a) - new Date(b));

    const cumulativeData = allDates.map(dateStr => {
      const date = new Date(dateStr);
      return investments
        .filter(inv => new Date(inv.date) <= date)
        .reduce((sum, inv) => sum + Number(inv.amount), 0);
    });

    datasets.push({
      label: 'Total Portfolio',
      data: cumulativeData,
      borderColor: '#000000',
      borderWidth: 3,
      fill: false,
      tension: 0.4
    });

    // Create / update chart with zoom/pan enabled
    if (patternsChartObj) {
      patternsChartObj.data.labels = allDates;
      patternsChartObj.data.datasets = datasets;
      patternsChartObj.update();
    } else {
      patternsChartObj = new Chart(ctx, {
        type: 'line',
        data: { labels: allDates, datasets },
        options: {
          responsive: true,
          plugins: { 
            legend: { position: 'top' }, 
            tooltip: { mode: 'index', intersect: false },
            zoom: {
              pan: { enabled: true, mode: 'x' },
              zoom: { enabled: true, mode: 'x' }
            }
          },
          interaction: { mode: 'nearest', axis: 'x', intersect: false },
          scales: { y: { beginAtZero: true } }
        }
      });
    }

    // Update cumulative growth display
    const total = cumulativeData[cumulativeData.length-1] || 0;
    const totalElem = document.getElementById('total-growth');
    if (totalElem) totalElem.textContent = `Total Growth: $${total.toFixed(2)}`;

  } catch (err) {
    console.error('Error loading patterns chart:', err);
  }
}

// ------------------- EVENT LISTENERS -------------------
document.addEventListener('DOMContentLoaded', () => {
  loadInvestments();
  loadLessons();
  loadPatternChart();

  filterSelect?.addEventListener('change', loadPatternChart);
  startDateInput?.addEventListener('change', loadPatternChart);
  endDateInput?.addEventListener('change', loadPatternChart);
});

// ---------------- EXPORT FUNCTIONS ----------------
function exportInvestments() {
  window.location.href = '/export/investments';
}

function exportLessons() {
  window.location.href = '/export/lessons';
}

// ---------------- IMPORT FUNCTIONS ----------------
async function importInvestments() {
  const fileInput = document.getElementById('import-investments-file');
  if (!fileInput.files.length) return alert('Select a file first.');

  const formData = new FormData();
  formData.append('file', fileInput.files[0]);

  const res = await fetch('/import/investments', { method: 'POST', body: formData });
  const data = await res.json();
  if (data.success) {
    alert(`Imported ${data.imported} investments.`);
    loadInvestments();
    loadPatternChart();
  } else alert('Import failed.');
}

async function importLessons() {
  const fileInput = document.getElementById('import-lessons-file');
  if (!fileInput.files.length) return alert('Select a file first.');

  const formData = new FormData();
  formData.append('file', fileInput.files[0]);

  const res = await fetch('/import/lessons', { method: 'POST', body: formData });
  const data = await res.json();
  if (data.success) {
    alert(`Imported ${data.imported} lessons.`);
    loadLessons();
  } else alert('Import failed.');
}
// Toggle settings panel
function toggleSettings() {
  document.getElementById('settings-panel').classList.toggle('active');
}

// Dark mode toggle
const darkModeToggle = document.getElementById('dark-mode-toggle');
darkModeToggle.addEventListener('change', () => {
  document.body.classList.toggle('dark-mode', darkModeToggle.checked);
  localStorage.setItem('darkMode', darkModeToggle.checked); // save preference
});

// Font size toggle
const fontSizeToggle = document.getElementById('font-size-toggle');
fontSizeToggle.addEventListener('change', () => {
  document.body.style.fontSize = fontSizeToggle.checked ? '1.1rem' : '1rem';
  localStorage.setItem('largeFont', fontSizeToggle.checked);
});

// Load settings on page load
document.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('darkMode') === 'true') {
    document.body.classList.add('dark-mode');
    darkModeToggle.checked = true;
  }
  if (localStorage.getItem('largeFont') === 'true') {
    document.body.style.fontSize = '1.1rem';
    fontSizeToggle.checked = true;
  }
});
const hamburger = document.querySelector('.hamburger');
const navLinks = document.querySelector('.nav-links');

function toggleHamburger() {
  hamburger.classList.toggle('toggle');
  navLinks.classList.toggle('active');
}
document.addEventListener('DOMContentLoaded', () => {
  const fonts = ['Inter, sans-serif', 'Arial, sans-serif', 'Georgia, serif', 'Courier New, monospace'];
  let fontIndex = Number(localStorage.getItem('fontIndex')) || 0;

  const fontSizes = ['14px', '16px', '18px', '20px'];
  const fontSizeLabels = ['Small', 'Normal', 'Large', 'Really Large'];
  let fontSizeIndex = Number(localStorage.getItem('fontSizeIndex')) || 1;

  const fontBtn = document.getElementById('font-toggle');
  const fontSizesBtn = document.getElementById('fontsize-toggle');

  if (fontBtn) {
    // Set initial value
    document.body.style.fontFamily = fonts[fontIndex];
    fontBtn.textContent = fonts[fontIndex].split(',')[0];

    fontBtn.addEventListener('click', () => {
      fontIndex = (fontIndex + 1) % fonts.length;
      document.body.style.fontFamily = fonts[fontIndex];
      fontBtn.textContent = fonts[fontIndex].split(',')[0];
      localStorage.setItem('fontIndex', fontIndex);
    });
  }

  if (fontSizesBtn) {
    document.body.style.fontSize = fontSizes[fontSizeIndex];
    fontSizesBtn.textContent = fontSizeLabels[fontSizeIndex];

    fontSizesBtn.addEventListener('click', () => {
      fontSizeIndex = (fontSizeIndex + 1) % fontSizes.length;
      document.body.style.fontSize = fontSizes[fontSizeIndex];
      fontSizesBtn.textContent = fontSizeLabels[fontSizeIndex];
      localStorage.setItem('fontSizeIndex', fontSizeIndex);
    });
  }
});
