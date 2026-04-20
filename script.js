// Building definitions with their box ranges
const buildings = [
    { id: 'A', name: 'Rakennus A', start: 1, end: 18 },
    { id: 'B', name: 'Rakennus B', start: 19, end: 36 },
    { id: 'C', name: 'Rakennus C', start: 71, end: 100 },
    { id: 'D', name: 'Rakennus D', start: 37, end: 38 },
    { id: 'E', name: 'Rakennus E', start: 39, end: 47 },
    { id: 'F', name: 'Rakennus F', start: 48, end: 53 }
];

const API_BASE_URL = '/api';

// State management
let reservations = {};
let horses = [];
let trainers = [];
let currentBuildingId = null;

// DOM Elements
const buildingsGrid = document.getElementById('buildings-grid');
const rightPanel = document.getElementById('right-panel');
const emptyState = document.getElementById('empty-state');
const buildingView = document.getElementById('building-view');
const currentBuildingTitle = document.getElementById('current-building-title');
const boxesGrid = document.getElementById('boxes-grid');
const closeBuildingViewBtn = document.getElementById('close-building-view');
const clearAllBtn = document.getElementById('clear-all-btn');

// Modal Elements
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modal-title');
const closeModalBtn = document.getElementById('close-modal');
const cancelModalBtn = document.getElementById('cancel-modal-btn');
const reservationForm = document.getElementById('reservation-form');
const deleteReservationBtn = document.getElementById('delete-reservation-btn');
const boxIdInput = document.getElementById('box-id');
const horseNameInput = document.getElementById('horse-name');
const trainerInput = document.getElementById('trainer');
const arrivalTimeInput = document.getElementById('arrival-time');
const departureTimeInput = document.getElementById('departure-time');
const horsesList = document.getElementById('horses-list');
const trainersList = document.getElementById('trainers-list');

// Initialize the application
async function init() {
    await loadData();
    renderDataLists();
    renderBuildings();
    setupEventListeners();
}

async function apiRequest(path, options = {}) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
        headers: {
            'Content-Type': 'application/json',
            ...(options.headers || {})
        },
        ...options
    });

    let payload = null;
    try {
        payload = await response.json();
    } catch (_) {
        payload = null;
    }

    if (!response.ok) {
        const errorMessage = payload?.error || 'Palvelinvirhe.';
        throw new Error(errorMessage);
    }

    return payload;
}

function toDateTimeLocalValue(dateTimeString) {
    if (!dateTimeString) return '';
    return dateTimeString.replace(' ', 'T').slice(0, 16);
}

function toSqlDateTime(dateTimeLocalValue) {
    if (!dateTimeLocalValue) return '';
    return `${dateTimeLocalValue.replace('T', ' ')}:00`;
}

function renderDataLists() {
    horsesList.innerHTML = horses.map(name => `<option value="${name}"></option>`).join('');
    trainersList.innerHTML = trainers.map(name => `<option value="${name}"></option>`).join('');
}

async function loadData() {
    const data = await apiRequest('/data');

    horses = data.horses || [];
    trainers = data.trainers || [];
    reservations = {};

    for (const stable of data.stables || []) {
        if (!stable.varattu) continue;
        const reservation = data.reservations?.[stable.id] || {};
        reservations[stable.id] = {
            horseName: reservation.horseName || '',
            trainer: reservation.trainer || '',
            arrivalTime: toDateTimeLocalValue(reservation.arrivalTime),
            departureTime: toDateTimeLocalValue(reservation.departureTime)
        };
    }
}

// Render the left panel building cards
function renderBuildings() {
    buildingsGrid.innerHTML = '';
    
    buildings.forEach(building => {
        const totalBoxes = building.end - building.start + 1;
        
        // Calculate free boxes
        let reservedCount = 0;
        for (let i = building.start; i <= building.end; i++) {
            if (reservations[i]) reservedCount++;
        }
        const freeBoxes = totalBoxes - reservedCount;

        const card = document.createElement('div');
        card.className = `building-card ${currentBuildingId === building.id ? 'active' : ''}`;
        card.onclick = () => selectBuilding(building.id);
        
        card.innerHTML = `
            <h3>${building.name}</h3>
            <div class="building-stats">
                <div class="stat-group">
                    <span class="stat-label">Vapaa</span>
                    <span class="stat-value">${freeBoxes}</span>
                </div>
                <div class="stat-group">
                    <span class="stat-label">Yhteensä</span>
                    <span class="stat-value">${totalBoxes}</span>
                </div>
            </div>
        `;
        buildingsGrid.appendChild(card);
    });
}

// Select a building and show its boxes
function selectBuilding(id) {
    currentBuildingId = id;
    renderBuildings(); // Re-render to update active state
    
    const building = buildings.find(b => b.id === id);
    if (!building) return;

    emptyState.classList.add('hidden');
    buildingView.classList.remove('hidden');
    currentBuildingTitle.textContent = building.name;
    
    renderBoxes(building);
}

// Render the boxes grid for the selected building
function renderBoxes(building) {
    boxesGrid.innerHTML = '';
    
    for (let i = building.start; i <= building.end; i++) {
        const box = document.createElement('div');
        const isReserved = !!reservations[i];
        
        box.className = `box ${isReserved ? 'reserved' : ''}`;
        box.textContent = i;
        box.onclick = () => openModal(i);
        
        boxesGrid.appendChild(box);
    }
}

// Open the reservation modal
function openModal(boxNumber) {
    boxIdInput.value = boxNumber;
    const reservation = reservations[boxNumber];
    
    if (reservation) {
        // Edit/View mode
        modalTitle.textContent = `Karsinan ${boxNumber} tiedot`;
        horseNameInput.value = reservation.horseName;
        trainerInput.value = reservation.trainer;
        arrivalTimeInput.value = reservation.arrivalTime;
        departureTimeInput.value = reservation.departureTime;
        deleteReservationBtn.classList.remove('hidden');
    } else {
        // Create mode
        modalTitle.textContent = `Varaa karsina ${boxNumber}`;
        reservationForm.reset();
        boxIdInput.value = boxNumber; // Reset clears hidden inputs too sometimes
        deleteReservationBtn.classList.add('hidden');
    }
    
    modal.classList.remove('hidden');
}

// Close the modal
function closeModal() {
    modal.classList.add('hidden');
    reservationForm.reset();
}

// Save reservation
async function saveReservation(e) {
    e.preventDefault();

    try {
        const boxNumber = boxIdInput.value;
        await apiRequest(`/reservations/${boxNumber}`, {
            method: 'POST',
            body: JSON.stringify({
                horseName: horseNameInput.value,
                trainer: trainerInput.value,
                arrivalTime: toSqlDateTime(arrivalTimeInput.value),
                departureTime: toSqlDateTime(departureTimeInput.value)
            })
        });

        await loadData();
        renderDataLists();
        closeModal();

        if (currentBuildingId) {
            selectBuilding(currentBuildingId);
        } else {
            renderBuildings();
        }
    } catch (error) {
        alert(`Varauksen tallennus epäonnistui: ${error.message}`);
    }
}

// Delete reservation
async function deleteReservation() {
    try {
        const boxNumber = boxIdInput.value;
        await apiRequest(`/reservations/${boxNumber}`, { method: 'DELETE' });

        await loadData();
        renderDataLists();
        closeModal();

        if (currentBuildingId) {
            selectBuilding(currentBuildingId);
        } else {
            renderBuildings();
        }
    } catch (error) {
        alert(`Varauksen poisto epäonnistui: ${error.message}`);
    }
}

// Clear all reservations
async function clearAllReservations() {
    if (confirm('Haluatko varmasti tyhjentää kaikki varaukset? Tätä toimintoa ei voi perua.')) {
        try {
            await apiRequest('/reservations', { method: 'DELETE' });
            await loadData();
            renderDataLists();

            if (currentBuildingId) {
                selectBuilding(currentBuildingId);
            } else {
                renderBuildings();
            }
        } catch (error) {
            alert(`Varausten tyhjennys epäonnistui: ${error.message}`);
        }
    }
}

// Setup all event listeners
function setupEventListeners() {
    closeBuildingViewBtn.addEventListener('click', () => {
        currentBuildingId = null;
        emptyState.classList.remove('hidden');
        buildingView.classList.add('hidden');
        renderBuildings();
    });
    
    closeModalBtn.addEventListener('click', closeModal);
    cancelModalBtn.addEventListener('click', closeModal);
    
    // Close modal on outside click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });
    
    reservationForm.addEventListener('submit', saveReservation);
    deleteReservationBtn.addEventListener('click', deleteReservation);
    clearAllBtn.addEventListener('click', clearAllReservations);
}

// Start the app
init().catch((error) => {
    alert(`Datan lataus epäonnistui: ${error.message}`);
});