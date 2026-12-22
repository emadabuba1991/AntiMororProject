document.querySelectorAll('.nav-dot-item').forEach(item => {
    item.addEventListener('click', function(e) {
        // إزالة التفعيل من الكل
        document.querySelectorAll('.nav-dot-item').forEach(el => {
            el.classList.remove('active');
        });
        // تفعيل العنصر المضغوط
        this.classList.add('active');

        // إخفاء كل الصفحات
        document.querySelectorAll('.page-section').forEach(section => {
            section.classList.remove('active');
        });

        // إظهار الصفحة المطلوبة
        const pageId = this.dataset.page;
        const targetSection = document.getElementById('page-' + pageId);
        if (targetSection) {
            targetSection.classList.add('active');
        }

        // تحديث رسالة "لا توجد بيانات" في صفحة الكشف
        if (pageId === 'reports') {
            updateEmptyMessage();
        }
    });
});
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