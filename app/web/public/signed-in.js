/* The small Google window ends here. It tells the page that opened it how it went. */
new BroadcastChannel('sevawell-google').postMessage({ problem: new URLSearchParams(location.search).get('problem') });
window.close();
