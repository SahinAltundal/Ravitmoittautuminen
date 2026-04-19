// Building definitions with their box ranges
const buildings = [
    { id: 'A', name: 'Rakennus A', start: 1, end: 18 },
    { id: 'B', name: 'Rakennus B', start: 19, end: 36 },
    { id: 'C', name: 'Rakennus C', start: 71, end: 100 },
    { id: 'D', name: 'Rakennus D', start: 37, end: 38 },
    { id: 'E', name: 'Rakennus E', start: 39, end: 47 },
    { id: 'F', name: 'Rakennus F', start: 48, end: 53 }
];

// State management
let reservations = JSON.parse(localStorage.getItem('tallikartta_reservations')) || {};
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

// Initialize the application
function init() {
    renderBuildings();
    setupEventListeners();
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
function saveReservation(e) {
    e.preventDefault();
    
    const boxNumber = boxIdInput.value;
    reservations[boxNumber] = {
        horseName: horseNameInput.value,
        trainer: trainerInput.value,
        arrivalTime: arrivalTimeInput.value,
        departureTime: departureTimeInput.value
    };
    
    saveToLocalStorage();
    closeModal();
    
    // Re-render current view
    if (currentBuildingId) {
        selectBuilding(currentBuildingId);
    } else {
        renderBuildings();
    }
}

// Delete reservation
function deleteReservation() {
    const boxNumber = boxIdInput.value;
    delete reservations[boxNumber];
    
    saveToLocalStorage();
    closeModal();
    
    // Re-render current view
    if (currentBuildingId) {
        selectBuilding(currentBuildingId);
    } else {
        renderBuildings();
    }
}

// Clear all reservations
function clearAllReservations() {
    if (confirm('Haluatko varmasti tyhjentää kaikki varaukset? Tätä toimintoa ei voi perua.')) {
        reservations = {};
        saveToLocalStorage();
        
        if (currentBuildingId) {
            selectBuilding(currentBuildingId);
        } else {
            renderBuildings();
        }
    }
}

// Save to Local Storage
function saveToLocalStorage() {
    localStorage.setItem('tallikartta_reservations', JSON.stringify(reservations));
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
init();