/* ============================================================
   RTU CGPA Predictor — script.js
   ============================================================ */

/* ----- Semester data: fixed credits per RTU syllabus ----- */
const SEMESTERS = [
  { name: '1st Semester', credits: 20.5 },
  { name: '2nd Semester', credits: 20.5 },
  { name: '3rd Semester', credits: 24.5 },
  { name: '4th Semester', credits: 23.5 },
  { name: '5th Semester', credits: 23.0 },
  { name: '6th Semester', credits: 23.5 },
  { name: '7th Semester', credits: 15.0 },
  { name: '8th Semester', credits: 15.5 },
];

/* ----- DOM references ----- */
const tableBody      = document.getElementById('tableBody');
const summaryCard    = document.getElementById('summaryCard');
const summaryCgpa    = document.getElementById('summaryCgpa');
const summaryMeta    = document.getElementById('summaryMeta');
const statSemCount   = document.getElementById('statSemCount');
const statGradePoints= document.getElementById('statGradePoints');
const statCredits    = document.getElementById('statCredits');
const resetBtn       = document.getElementById('resetBtn');
const copyBtn        = document.getElementById('copyBtn');

/* Holds references to each row's input, gradePoints cell, and cgpa cell */
const rowRefs = [];

/* ----- Build table rows ----- */
function buildTable() {
  tableBody.innerHTML = '';
  rowRefs.length = 0;

  SEMESTERS.forEach((sem, idx) => {
    const tr = document.createElement('tr');
    tr.id = `row-${idx}`;

    // Semester name cell
    const tdName = document.createElement('td');
    tdName.className = 'sem-name';
    tdName.innerHTML = `${sem.name} <span class="badge-predicted" id="badge-${idx}" style="display:none">Predicted</span>`;

    // Credits cell
    const tdCredits = document.createElement('td');
    tdCredits.textContent = sem.credits;

    // SGPA input cell
    const tdSgpa = document.createElement('td');
    const input = document.createElement('input');
    input.type = 'number';
    input.id = `sgpa-${idx}`;
    input.min = '0';
    input.max = '10';
    input.step = '0.01';
    input.placeholder = '—';
    input.setAttribute('aria-label', `SGPA for ${sem.name}`);
    input.addEventListener('input', () => {
      clampInput(input);
      recalculate();
    });
    tdSgpa.appendChild(input);

    // Grade Points cell (read-only)
    const tdGp = document.createElement('td');
    tdGp.className = 'grade-points';
    tdGp.id = `gp-${idx}`;
    tdGp.textContent = '—';

    // CGPA cell (read-only)
    const tdCgpa = document.createElement('td');
    tdCgpa.className = 'cgpa-cell';
    tdCgpa.id = `cgpa-${idx}`;
    tdCgpa.textContent = '—';

    tr.appendChild(tdName);
    tr.appendChild(tdCredits);
    tr.appendChild(tdSgpa);
    tr.appendChild(tdGp);
    tr.appendChild(tdCgpa);

    tableBody.appendChild(tr);

    rowRefs.push({ tr, input, tdGp, tdCgpa, badge: document.getElementById(`badge-${idx}`) });
  });
}

/* ----- Clamp SGPA input to [0, 10] ----- */
function clampInput(input) {
  let val = parseFloat(input.value);
  if (isNaN(val)) return;
  if (val < 0)  { input.value = '0';  val = 0;  }
  if (val > 10) { input.value = '10'; val = 10; }
}

/* ----- Core calculation ----- */
function recalculate() {
  /* Collect SGPA values; null means not entered */
  const sgpaValues = rowRefs.map(r => {
    const v = parseFloat(r.input.value);
    return isNaN(v) ? null : v;
  });

  /*
   * Determine the last consecutive filled semester from sem 0.
   * Semesters filled beyond a gap are treated as "Predicted".
   */
  let lastConsecutive = -1;
  for (let i = 0; i < SEMESTERS.length; i++) {
    if (sgpaValues[i] !== null) lastConsecutive = i;
    else break;
  }

  let runningGradePoints = 0;
  let runningCredits     = 0;
  let lastCgpa           = null;
  let totalFilledSems    = 0;

  /* Arrays for chart — actual vs predicted */
  const actualLabels    = [];
  const actualCgpa      = [];
  const predictedLabels = [];
  const predictedCgpa   = [];

  /* Previous CGPA for connecting actual→predicted segment */
  let lastActualCgpa  = null;
  let lastActualIndex = -1;

  rowRefs.forEach((ref, idx) => {
    const sgpa    = sgpaValues[idx];
    const credits = SEMESTERS[idx].credits;
    const isPredicted = sgpa !== null && idx > lastConsecutive;
    const hasData     = sgpa !== null;

    /* ----- Update "Predicted" badge and row style ----- */
    ref.badge.style.display = isPredicted ? 'inline-block' : 'none';
    ref.tr.classList.toggle('row-predicted', isPredicted);

    if (!hasData) {
      /* No data: clear cells */
      ref.tdGp.textContent   = '—';
      ref.tdCgpa.textContent = '—';
      ref.tdCgpa.className   = 'cgpa-cell';
      return;
    }

    /* ----- Calculate ----- */
    const gradePoints = sgpa * credits;
    runningGradePoints += gradePoints;
    runningCredits     += credits;

    const cgpa = runningGradePoints / runningCredits;
    lastCgpa   = cgpa;
    totalFilledSems++;

    /* ----- Update cells ----- */
    ref.tdGp.textContent   = gradePoints.toFixed(2);
    ref.tdCgpa.textContent = cgpa.toFixed(2);

    /* Color class */
    const colorClass = getColorClass(cgpa);
    ref.tdCgpa.className = `cgpa-cell ${colorClass}`;

    /* Flash animation */
    ref.tdCgpa.classList.remove('flash');
    void ref.tdCgpa.offsetWidth; // reflow to restart animation
    ref.tdCgpa.classList.add('flash');

    /* ----- Chart data ----- */
    if (!isPredicted) {
      actualLabels.push(`Sem ${idx + 1}`);
      actualCgpa.push(parseFloat(cgpa.toFixed(2)));
      lastActualCgpa  = parseFloat(cgpa.toFixed(2));
      lastActualIndex = actualCgpa.length - 1;
    } else {
      predictedLabels.push(`Sem ${idx + 1}`);
      predictedCgpa.push(parseFloat(cgpa.toFixed(2)));
    }
  });

  /* ----- Update summary card ----- */
  updateSummary(lastCgpa, totalFilledSems, runningGradePoints, runningCredits);

  /* ----- Update chart ----- */
  updateChart(actualLabels, actualCgpa, predictedLabels, predictedCgpa,
              lastActualCgpa, lastCgpa);
}

/* ----- Returns CSS class based on CGPA value ----- */
function getColorClass(cgpa) {
  if (cgpa >= 8.0) return 'green-text';
  if (cgpa >= 6.0) return 'yellow-text';
  return 'red-text';
}

/* ----- Update summary card ----- */
function updateSummary(cgpa, filledSems, totalGp, totalCred) {
  // Remove existing color classes
  summaryCard.classList.remove('green-card', 'yellow-card', 'red-card');
  summaryCgpa.classList.remove('green-text', 'yellow-text', 'red-text');

  if (cgpa === null) {
    summaryCgpa.textContent = '—';
    summaryMeta.textContent = 'Enter your SGPA to get started';
    statSemCount.textContent    = `0 / 8`;
    statGradePoints.textContent = '0.00';
    statCredits.textContent     = '0';
    return;
  }

  const colorClass = getColorClass(cgpa);
  const cardClass  = colorClass.replace('text', 'card');

  summaryCgpa.textContent = cgpa.toFixed(2);
  summaryCgpa.classList.add(colorClass);
  summaryCard.classList.add(cardClass);

  const label = cgpa >= 8.0 ? 'Excellent' : cgpa >= 6.0 ? 'Average' : 'Needs Improvement';
  summaryMeta.textContent = `${label} — Based on ${filledSems} semester${filledSems !== 1 ? 's' : ''}`;

  statSemCount.textContent    = `${filledSems} / 8`;
  statGradePoints.textContent = totalGp.toFixed(2);
  statCredits.textContent     = totalCred.toFixed(1);
}

/* ============================================================
   CHART (Chart.js)
   ============================================================ */
let cgpaChart = null;

function initChart() {
  const ctx = document.getElementById('cgpaChart').getContext('2d');

  cgpaChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        /* Dataset 0: Actual semesters — solid line */
        {
          label: 'Actual CGPA',
          data: [],
          borderColor: '#4f46e5',
          backgroundColor: 'rgba(79, 70, 229, 0.12)',
          pointBackgroundColor: '#4f46e5',
          pointRadius: 6,
          pointHoverRadius: 8,
          borderWidth: 3,
          fill: true,
          tension: 0.35,
        },
        /* Dataset 1: Predicted semesters — dashed line */
        {
          label: 'Predicted CGPA',
          data: [],
          borderColor: '#f59e0b',
          backgroundColor: 'rgba(245, 158, 11, 0.08)',
          pointBackgroundColor: '#f59e0b',
          pointRadius: 6,
          pointHoverRadius: 8,
          borderWidth: 3,
          borderDash: [6, 4],
          fill: true,
          tension: 0.35,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: {
            font: { size: 12, family: "'Segoe UI', sans-serif" },
            usePointStyle: true,
            pointStyle: 'circle',
            padding: 20,
          },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const cgpa = ctx.parsed.y;
              const label = cgpa >= 8.0 ? 'Excellent' : cgpa >= 6.0 ? 'Average' : 'Needs Improvement';
              return ` CGPA: ${cgpa.toFixed(2)}  (${label})`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 12 } },
        },
        y: {
          min: 0,
          max: 10,
          ticks: {
            stepSize: 1,
            font: { size: 12 },
          },
          grid: { color: '#f1f5f9' },
          title: {
            display: true,
            text: 'CGPA',
            font: { size: 12, weight: 'bold' },
          },
        },
      },
      animation: { duration: 400 },
    },
  });
}

function updateChart(actualLabels, actualCgpa, predictedLabels, predictedCgpa,
                     lastActualCgpa, lastCgpa) {
  if (!cgpaChart) return;

  /*
   * For smooth connection between actual and predicted segments,
   * prepend the last actual point to the predicted dataset.
   */
  const connectedPredictedLabels = lastActualCgpa !== null && predictedCgpa.length > 0
    ? [actualLabels[actualLabels.length - 1], ...predictedLabels]
    : predictedLabels;

  const connectedPredictedData = lastActualCgpa !== null && predictedCgpa.length > 0
    ? [lastActualCgpa, ...predictedCgpa]
    : predictedCgpa;

  /* Merge all labels for x-axis */
  const allLabels = [...new Set([...actualLabels, ...predictedLabels])];

  cgpaChart.data.labels = allLabels.length > 0 ? allLabels : ['No data'];

  /* Actual dataset */
  cgpaChart.data.datasets[0].data = actualCgpa;
  cgpaChart.data.datasets[0].labels = actualLabels;

  /* Predicted dataset */
  cgpaChart.data.datasets[1].data = connectedPredictedData;

  /*
   * Update actual line color based on final CGPA
   */
  if (lastCgpa !== null) {
    const color = lastCgpa >= 8.0 ? '#22c55e' : lastCgpa >= 6.0 ? '#f59e0b' : '#ef4444';
    if (actualCgpa.length > 0) {
      cgpaChart.data.datasets[0].borderColor = color;
      cgpaChart.data.datasets[0].pointBackgroundColor = color;
      cgpaChart.data.datasets[0].backgroundColor = hexToRgba(color, 0.1);
    }
  } else {
    /* Reset to default indigo */
    cgpaChart.data.datasets[0].borderColor = '#4f46e5';
    cgpaChart.data.datasets[0].pointBackgroundColor = '#4f46e5';
    cgpaChart.data.datasets[0].backgroundColor = 'rgba(79,70,229,0.12)';
  }

  cgpaChart.update();
}

/* Helper: hex color → rgba string */
function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

/* ============================================================
   RESET
   ============================================================ */
function resetAll() {
  rowRefs.forEach(ref => {
    ref.input.value        = '';
    ref.tdGp.textContent   = '—';
    ref.tdCgpa.textContent = '—';
    ref.tdCgpa.className   = 'cgpa-cell';
    ref.badge.style.display = 'none';
    ref.tr.classList.remove('row-predicted');
  });

  updateSummary(null, 0, 0, 0);

  /* Reset chart */
  if (cgpaChart) {
    cgpaChart.data.labels = [];
    cgpaChart.data.datasets[0].data = [];
    cgpaChart.data.datasets[1].data = [];
    cgpaChart.data.datasets[0].borderColor = '#4f46e5';
    cgpaChart.data.datasets[0].pointBackgroundColor = '#4f46e5';
    cgpaChart.data.datasets[0].backgroundColor = 'rgba(79,70,229,0.12)';
    cgpaChart.update();
  }
}

/* ============================================================
   COPY RESULTS
   ============================================================ */
function copyResults() {
  const lines = ['RTU CGPA Predictor — Results', ''];
  lines.push(`${'Semester'.padEnd(16)} ${'Credits'.padEnd(8)} ${'SGPA'.padEnd(8)} ${'Grade Pts'.padEnd(12)} CGPA`);
  lines.push('─'.repeat(60));

  rowRefs.forEach((ref, idx) => {
    const sgpa = parseFloat(ref.input.value);
    const sem  = SEMESTERS[idx].name;
    const cred = SEMESTERS[idx].credits;
    const gp   = isNaN(sgpa) ? '—' : ref.tdGp.textContent;
    const cgpa = isNaN(sgpa) ? '—' : ref.tdCgpa.textContent;
    const sgpaStr = isNaN(sgpa) ? '—' : sgpa.toFixed(2);
    lines.push(`${sem.padEnd(16)} ${String(cred).padEnd(8)} ${sgpaStr.padEnd(8)} ${gp.padEnd(12)} ${cgpa}`);
  });

  lines.push('');
  lines.push(`Final CGPA: ${summaryCgpa.textContent}`);
  lines.push('Generated by RTU CGPA Predictor — rhythmgadiya@gmail.com');

  navigator.clipboard.writeText(lines.join('\n'))
    .then(() => {
      copyBtn.textContent = '✓ Copied!';
      setTimeout(() => { copyBtn.innerHTML = '&#128203; Copy Results'; }, 2000);
    })
    .catch(() => {
      copyBtn.textContent = 'Copy failed';
      setTimeout(() => { copyBtn.innerHTML = '&#128203; Copy Results'; }, 2000);
    });
}

/* ============================================================
   INIT
   ============================================================ */
resetBtn.addEventListener('click', resetAll);
copyBtn.addEventListener('click', copyResults);

buildTable();
initChart();
