// GLOBAL VARIABLES
// ======================================================
// عناصر السيارات
let first = document.getElementById("oneNumber");
let second = document.getElementById("manyNumbers");

// عناصر الدراجات
let bikeLetter = document.getElementById("bikeLetter");
let bikeNumbers = document.getElementById("bikeNumbers");

let selectedType = "";
let selectedViolation = "";
let isGovernment = false;
let currentVehicle = 'cars'; // 'cars' or 'bikes'
// Store all violations here
let violations = [];
let editingViolationId = null;
let isEditing = false;