// ======================================================
// UI FUNCTIONS
// ======================================================


// ======================================================
// RENDERING
// ======================================================
// ===== تحديث رسالة عدم وجود بيانات =====
function updateEmptyMessage() {
    const resultBody = document.getElementById('result');
    const emptyMsg = document.getElementById('emptyMessage');
    if (resultBody.children.length === 0) {
        emptyMsg.style.display = 'block';
    } else {
        emptyMsg.style.display = 'none';
    }
}

function renderTable() {

    const tbody = document.getElementById("result");
    tbody.innerHTML = "";

    const fragment = document.createDocumentFragment();

    const search =
        document.getElementById("searchInput")?.value
            .trim()
            .toLowerCase() || "";

    violations
        .filter(v => {

            if (v.status === "Cancelled")
                return false;

            if (search === "")
                return true;

            return (
                v.plate.toLowerCase().includes(search) ||
                v.violation.toLowerCase().includes(search) ||
                v.plateType.toLowerCase().includes(search)
            );

        })
        .forEach(v => {

            const tr = document.createElement("tr");

            tr.onclick = () => editViolation(v.id);

            tr.innerHTML = `
                <td>${v.plateType}</td>
                <td>${v.violation}</td>
                <td>${v.plate}</td>
                <td>
                    <button class="delete-btn">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            `;

            tr.querySelector(".delete-btn").onclick = function(e){

                e.stopPropagation();

                deleteViolation(v.id);

            };

            fragment.appendChild(tr);

        });

    tbody.appendChild(fragment);

    colorTable();
    updateEmptyMessage();
    updateStatistics();
}
function resetForm() {

    // Clear violation
    selectedViolation = "";

    document.querySelectorAll(".key").forEach(k => {
        k.classList.remove("selected");
    });

    // Clear plate type (cars only)
    if (currentVehicle === "cars") {

        selectedType = "";

        document.querySelectorAll(".color").forEach(c => {
            c.classList.remove("selected");
        });

        first.value = "";
        second.value = "";

    } else {

        bikeLetter.value = "";
        bikeNumbers.value = "";

    }

    disableInputs(true);

}
/*
تلوين الجدول حسب نوع اللوحة
*/
function colorTable() {
    document.querySelectorAll("#result tr").forEach(row => {
        let typeCell = row.cells[0];
        let plateCell = row.cells[2];

        switch (typeCell.textContent.trim()) {
            case "خصوصي":
                plateCell.style.boxShadow = "inset 6px 0 0  #1976d2";
                
                break;
            case "أجرة":
                plateCell.style.boxShadow = "inset 6px 0 0 gold";
                
                break;
            case "نقل":
                plateCell.style.boxShadow = "inset 6px 0 0 red";
                
                break;
            case "حكومي":
                plateCell.style.boxShadow = "inset 6px 0 0 green";
                
                break;
            case "مؤقت":
                plateCell.style.boxShadow = "inset 6px 0 0 gray";
                
                break;
            case "دراجة نارية":
                plateCell.style.boxShadow = "inset 6px 0 0 white";
                
                
                break;
        }
    });
    updateEmptyMessage();
}
// ===== دالة للتنقل من الصفحة الرئيسية =====
function navigateTo(page) {
    document.querySelectorAll('.nav-dot-item').forEach(el => {
        el.classList.remove('active');
    });
    document.querySelector(`.nav-dot-item[data-page="${page}"]`).classList.add('active');

    document.querySelectorAll('.page-section').forEach(section => {
        section.classList.remove('active');
    });
    document.getElementById('page-' + page).classList.add('active');
}
function flipCard(){
    document.getElementById("flip-card-container").classList.toggle("flip");
}
function flipCard2(){
    document.getElementById("newContainer").classList.toggle("flip");
}
// ===== اختيار نوع المركبة =====
function selectVehicle(type) {
    currentVehicle = type;
    
    // تحديث أزرار السيارات/الدراجات
    document.getElementById('btnCars').classList.toggle('active-btn', type === 'cars');
    document.getElementById('btnBikes').classList.toggle('active-btn', type === 'bikes');
    
    const typesContainer = document.getElementById('typesContainer');
    const carsInput = document.getElementById('carsInput');
    const bikesInput = document.getElementById('bikesInput');
    
    if (type === 'cars') {
        // سيارات: إظهار جميع الألوان وحقول السيارات
        typesContainer.classList.remove('hidden-types');
        carsInput.style.display = 'flex';
        bikesInput.style.display = 'none';
        
        // إعادة تعيين تحديدات الدراجات
        bikeLetter.value = "";
        bikeNumbers.value = "";
        
        // إعادة تعيين التحديدات
        document.querySelectorAll(".color").forEach(c => {
            c.classList.remove("selected");
        });
        selectedType = "";
        isGovernment = false;
        
        // تحديث حقول الإدخال
        first.classList.remove('hidden');
        second.classList.remove('full-width');
        
    } else {
        // دراجات: إخفاء جميع الألوان
        typesContainer.classList.add('hidden-types');
        carsInput.style.display = 'none';
        bikesInput.style.display = 'flex';
        
        // إعادة تعيين تحديدات السيارات
        first.value = "";
        second.value = "";
        
        // إعادة تعيين التحديدات
        document.querySelectorAll(".color").forEach(c => {
            c.classList.remove("selected");
        });
        
        // تعيين نوع الدراجات مباشرة
        selectedType = "دراجة نارية";
        isGovernment = false;
    }
    
    // إعادة تعيين المخالفة
    selectedViolation = "";
    document.querySelectorAll(".key").forEach(k => {
        k.classList.remove("selected");
    });
    
    // تعطيل حقول الإدخال حتى يتم اختيار المخالفة ونوع البيان
    disableInputs(true);
}

// ===== تعطيل/تفعيل حقول الإدخال =====
function disableInputs(disabled) {
    // حقول السيارات
    first.disabled = disabled;
    second.disabled = disabled;
    
    // حقول الدراجات
    bikeLetter.disabled = disabled;
    bikeNumbers.disabled = disabled;
    
    const opacity = disabled ? '0.5' : '1';
    first.style.opacity = opacity;
    second.style.opacity = opacity;
    bikeLetter.style.opacity = opacity;
    bikeNumbers.style.opacity = opacity;
    
    if (!disabled) {
        // التركيز على الحقل المناسب
        if (currentVehicle === 'cars') {
            if (!isGovernment && !first.disabled) {
                first.focus();
            } else if (!second.disabled) {
                second.focus();
            }
        } else {
            // دراجات: التركيز على حقل الحرف
            if (!bikeLetter.disabled) {
                bikeLetter.focus();
            }
        }
    }
}

// ===== التحقق من إمكانية تفعيل الإدخال =====
function checkEnableInputs() {
    // يجب اختيار مخالفة ونوع بيان (ما عدا في حالة الدراجات حيث النوع ثابت)
    if (currentVehicle === 'cars') {
        if (selectedViolation !== "" && selectedType !== "") {
            disableInputs(false);
        } else {
            disableInputs(true);
        }
    } else {
        // دراجات: النوع ثابت (دراجة)، نحتاج فقط مخالفة
        if (selectedViolation !== "") {
            disableInputs(false);
        } else {
            disableInputs(true);
        }
    }
}


/*
اختيار نوع البيان
*/
document.querySelectorAll(".color").forEach(item => {
    item.addEventListener("click", function() {
        // في حالة الدراجات، نمنع تغيير النوع
        if (currentVehicle === 'bikes') {
            return;
        }
        
        document.querySelectorAll(".color").forEach(c => {
            c.classList.remove("selected");
        });
        this.classList.add("selected");
        selectedType = this.dataset.type;

        // ===== التعديل 1: التحقق من النوع "حكومي" =====
        if (selectedType === "حكومي") {
            // إخفاء oneNumber وجعل manyNumbers بعرض كامل
            first.classList.add('hidden');
            second.classList.add('full-width');
            isGovernment = true;
        } else {
            // إظهار oneNumber وإرجاع manyNumbers للحجم الطبيعي
            first.classList.remove('hidden');
            second.classList.remove('full-width');
            isGovernment = false;
        }
        
        // التحقق من تفعيل الإدخال
        checkEnableInputs();
    });
});


/*
اختيار المخالفة من لوحة المفاتيح
*/
document.querySelectorAll(".key").forEach(btn => {
    btn.addEventListener("click", function() {
        document.querySelectorAll(".key").forEach(k => {
            k.classList.remove("selected");
        });
        this.classList.add("selected");
        selectedViolation = this.dataset.value;
        
        // التحقق من تفعيل الإدخال
        checkEnableInputs();
    });
});


/*
الانتقال من الفاصل الى الرقم (للسيارات فقط إذا لم يكن حكومي)
*/
first.addEventListener("input", function() {
    if (currentVehicle === 'cars' && !isGovernment && this.value.length >= 2) {
        this.value = this.value.slice(0, 2);
        second.focus();
    }
});

/*
الانتقال من حرف الدراجة إلى حقل الأرقام
*/
bikeLetter.addEventListener("input", function() {
    // السماح بحرف عربي واحد فقط
    const arabicRegex = /^[\u0600-\u06FF]$/;
    if (this.value.length > 0) {
        // إذا كان الإدخال ليس حرفاً عربياً، قم بإزالته
        if (!arabicRegex.test(this.value)) {
            this.value = "";
            return;
        }
        // إذا كان حرفاً عربياً صحيحاً، انتقل إلى حقل الأرقام
        if (this.value.length === 1) {
            bikeNumbers.focus();
        }
    }
});

/*
منع إدخال الأحرف في حقل أرقام الدراجة
*/
bikeNumbers.addEventListener("input", function() {
    // السماح فقط بالأرقام
    this.value = this.value.replace(/[^0-9]/g, '');
});

/*
منع إدخال الأحرف في حقل أرقام السيارات
*/
second.addEventListener("input", function() {
    if (currentVehicle === 'cars') {
        this.value = this.value.replace(/[^0-9]/g, '');
    }
});

/*
الحفظ بزر Enter
*/
function handleEnter(e) {
    if (e.key === "Enter") {
        saveData();
    }
}

second.addEventListener("keydown", handleEnter);
bikeNumbers.addEventListener("keydown", handleEnter);
bikeLetter.addEventListener("keydown", function(e) {
    if (e.key === "Enter") {
        saveData();
    }
});