function updateStatistics(){

    const active = violations.filter(v=>v.status!=="Cancelled");

    document.getElementById("totalViolations").textContent =
        active.length;

    document.getElementById("carsCount").textContent =
        active.filter(v=>v.vehicle==="cars").length;

    document.getElementById("bikesCount").textContent =
        active.filter(v=>v.vehicle==="bikes").length;

    const today = new Date().toDateString();

    document.getElementById("todayCount").textContent =
        active.filter(v=>{

            return new Date(v.createdAt).toDateString()===today;

        }).length;

}