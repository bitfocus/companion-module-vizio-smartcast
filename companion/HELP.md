# VIZIO SmartCast

Controls VIZIO SmartCast TVs over the local network.

## Setup

1. On the TV, set the power mode so the network stays available when off (often called **Quick Start** mode; Eco mode turns the network off).
2. Give the TV a fixed IP address (a DHCP reservation in your router).
3. Enter the IP address in the connection settings and save. Leave the port on **Automatic**.
4. With the TV on, press a button that has the **Pairing: Start** action. A PIN appears on the TV.
5. Enter the PIN in a **Pairing: Enter PIN** action on a second button and press it.
6. The token is saved automatically. You can delete both buttons.

If pairing reports `BLOCKED`, run **Pairing: Cancel** and start again.

## Power on

To wake a TV that no longer answers on the network, enter its MAC address in the settings. The module then sends a Wake-on-LAN packet before the power on command. Whether this works depends on the TV model, its power mode and your network.

## Actions

Pairing (start, PIN, cancel), power, input (list or manual name), mute, set volume, volume up/down, remote keys, launch app.

App IDs can change, and not every app is on every model.

## Feedbacks

Power state, selected input, mute state.

## Variables

information, power, current_input, volume, muted, cast_name, serial_number, model_name, version, cast_version, scpl_version, resolution. Some models do not report every device detail.
