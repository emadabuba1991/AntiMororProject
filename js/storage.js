function saveToLocalStorage() {
    localStorage.setItem("violations", JSON.stringify(violations));
}
function loadFromLocalStorage(){

    const saved = localStorage.getItem("violations");

    if(saved){

        violations = JSON.parse(saved);

    }

}