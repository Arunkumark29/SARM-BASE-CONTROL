const joystickContainer = document.getElementById('joystick-container');
const joystickKnob = document.getElementById('joystick-knob');
const xValue = document.getElementById('x-value');
const yValue = document.getElementById('y-value');
const connectButton = document.getElementById('bt-connect-button');
const rotateButton = document.getElementById('rotate-button');
const angleReadout = document.getElementById('angle-readout');
const angleValue = document.getElementById('angle-value');
const xBox = document.getElementById('x-box');
const yBox = document.getElementById('y-box');
const backButton = document.getElementById('back-button');
const joystickBase = document.getElementById('joystick-base');

// BLE UUIDs - Must match Arduino
const SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b";
const CHARACTERISTIC_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8";
const DEVICE_NAME = "SARM_WEB_CONTROLLER";

let bleCharacteristic = null;
let bluetoothDevice = null;
let isConnected = false;
let lastSentCommand = "T:0,0";

let isDragging = false;
let joystickX = 0;
let joystickY = 0;
let containerRect = joystickContainer.getBoundingClientRect();
let knobSize = joystickKnob.offsetWidth;
let radius = containerRect.width / 2;

let controlMode = 'translate';

// --- BLE CONNECTION ---
connectButton.addEventListener('click', async () => {
    if (isConnected) return;
    try {
        connectButton.textContent = "SCANNING...";
        connectButton.classList.add('connecting');

        bluetoothDevice = await navigator.bluetooth.requestDevice({
            filters: [{ name: DEVICE_NAME }],
            optionalServices: [SERVICE_UUID]
        });

        connectButton.textContent = "CONNECTING...";
        bluetoothDevice.addEventListener('gattserverdisconnected', onDisconnected);

        const server = await bluetoothDevice.gatt.connect();
        const service = await server.getPrimaryService(SERVICE_UUID);
        bleCharacteristic = await service.getCharacteristic(CHARACTERISTIC_UUID);

        isConnected = true;
        connectButton.textContent = "CONNECTED";
        connectButton.classList.remove('connecting');
        connectButton.classList.add('connected');

    } catch (error) {
        console.error("Bluetooth connection failed:", error);
        connectButton.textContent = "CONNECT";
        connectButton.classList.remove('connecting');
        connectButton.classList.remove('connected');
        bluetoothDevice = null;
    }
});

function onDisconnected() {
    isConnected = false;
    bleCharacteristic = null;
    bluetoothDevice = null;
    connectButton.textContent = "CONNECT";
    connectButton.classList.remove('connected');

    joystickX = 0;
    joystickY = 0;
    updateDisplay();
}

async function sendData(command) {
    if (!bleCharacteristic || !isConnected) return;
    if (command === lastSentCommand) return;
    try {
        const encoder = new TextEncoder();
        await bleCharacteristic.writeValue(encoder.encode(command));
        lastSentCommand = command;
    } catch (error) {
        console.error("Error sending data:", error);
    }
}

// --- MODE SWITCHING ---
rotateButton.addEventListener('click', () => {
    controlMode = 'rotate';
    rotateButton.classList.add('active');
    joystickBase.classList.add('rotate-mode');
    xBox.classList.add('hidden');
    yBox.classList.add('hidden');
    angleReadout.classList.remove('hidden');
    backButton.classList.remove('hidden');
    sendData("T:0,0");
    lastSentCommand = "";
});

backButton.addEventListener('click', () => {
    controlMode = 'translate';
    rotateButton.classList.remove('active');
    joystickBase.classList.remove('rotate-mode');
    xBox.classList.remove('hidden');
    yBox.classList.remove('hidden');
    angleReadout.classList.add('hidden');
    backButton.classList.add('hidden');
    sendData("T:0,0");
    lastSentCommand = "";
});

// --- JOYSTICK CONTROL ---
function startDrag(event) {
    isDragging = true;
    joystickKnob.classList.add('dragging');
    containerRect = joystickContainer.getBoundingClientRect();
    radius = containerRect.width / 2;
    knobSize = joystickKnob.offsetWidth;

    document.addEventListener('mousemove', onDrag);
    document.addEventListener('mouseup', endDrag);
    document.addEventListener('touchmove', onDrag, { passive: false });
    document.addEventListener('touchend', endDrag);
}

function onDrag(event) {
    if (!isDragging) return;
    event.preventDefault();

    let clientX = event.touches ? event.touches[0].clientX : event.clientX;
    let clientY = event.touches ? event.touches[0].clientY : event.clientY;

    let x = clientX - containerRect.left - radius;
    let y = clientY - containerRect.top - radius;

    let distance = Math.sqrt(x * x + y * y);
    const maxDistance = radius - (knobSize / 2);

    if (controlMode === 'translate') {
        if (distance > maxDistance) {
            x = (x / distance) * maxDistance;
            y = (y / distance) * maxDistance;
        }
    } else {
        const ringRadius = maxDistance * 0.8;
        const deadZone = 10;

        if (distance < deadZone) {
            x = 0; y = 0;
        } else {
            x = (x / distance) * ringRadius;
            y = (y / distance) * ringRadius;
        }
    }

    joystickKnob.style.transform = `translate(${x}px, ${y}px)`;
    joystickX = Math.round((x / maxDistance) * 100);
    joystickY = Math.round((-y / maxDistance) * 100);

    if (controlMode === 'translate') {
        updateDisplay();
    } else {
        let angle = Math.atan2(joystickX, joystickY) * 180 / Math.PI;
        angle = (angle + 360) % 360;
        const angleInt = Math.round(angle);

        if (joystickX === 0 && joystickY === 0) {
            angleValue.textContent = 0;
            sendData("S");
            return;
        }

        angleValue.textContent = angleInt;

        if (angleInt >= 45 && angleInt <= 135) sendData("E");
        else if (angleInt >= 225 && angleInt <= 315) sendData("Q");
        else sendData("S");
    }
}

function endDrag() {
    if (!isDragging) return;
    isDragging = false;
    joystickKnob.classList.remove('dragging');
    joystickKnob.style.transform = `translate(0px, 0px)`;
    joystickX = 0;
    joystickY = 0;

    if (controlMode === 'translate') updateDisplay();
    else {
        sendData("S");
        angleValue.textContent = 0;
    }

    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('mouseup', endDrag);
    document.removeEventListener('touchmove', onDrag);
    document.removeEventListener('touchend', endDrag);
}

function updateDisplay() {
    xValue.textContent = joystickX;
    yValue.textContent = joystickY;
    if (joystickX === 0 && joystickY === 0) sendData("S");
    else {
        if (Math.abs(joystickY) >= Math.abs(joystickX)) {
            if (joystickY > 0) sendData("F");
            else sendData("B");
        } else {
            if (joystickX > 0) sendData("R");
            else sendData("L");
        }
    }
}

// --- INITIALIZE ---
joystickKnob.addEventListener('mousedown', startDrag);
joystickKnob.addEventListener('touchstart', startDrag, { passive: false });

window.addEventListener('resize', () => {
    containerRect = joystickContainer.getBoundingClientRect();
    radius = containerRect.width / 2;
});
