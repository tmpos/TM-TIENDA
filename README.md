# TM POS

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![License](https://img.shields.io/badge/license-ISC-green)

Sistema de Punto de Venta para tiendas de celulares y electrodomesticos con sincronizacion en la nube.

## Caracteristicas

- **POS**: Ventas con soporte para multiples formas de pago (efectivo, tarjeta, transferencia, cheque, pago mixto)
- **Inventario**: Gestion completa con categorias, marcas, accesorios, servicios, seriales, codigos de barra
- **Cuentas por Cobrar**: Control de creditos con interes, abonos, recibos PDF y notificaciones WhatsApp
- **Cuentas por Pagar**: Gestion de deudas a proveedores
- **Reportes**: Reporte General, Ventas, Ganancias, Gastos, DGII (606/607)
- **Multi-almacen**: Administracion de multiples sucursales
- **TM Cloud**: Sincronizacion con base de datos remota
- **Supabase**: Integracion con Supabase para respaldo en la nube
- **Garantias**: Gestion de garantias con acciones protegidas por OTP
- **Notas de Credito**: Devoluciones y notas de credito
- **Comprobantes Fiscales**: Integracion con sistemas fiscales (Alanube)

## Requisitos

- Windows 10/11
- 4GB RAM minimo
- 500MB espacio en disco

## Descarga

[![Descargar v1.0.0](https://img.shields.io/badge/Descargar-v1.0.0-brightgreen?style=for-the-badge&logo=windows)](https://github.com/tmpos/TM-TIENDA/releases/download/v1.0.0/TMPOS-Setup-1.0.0.exe)

## Instalacion

1. Descarga el instalador desde el enlace de arriba
2. Ejecuta `TMPOS-Setup-1.0.0.exe`
3. Sigue las instrucciones del asistente de instalacion
4. Al finalizar, la aplicacion se abrira automaticamente

## Tecnologias

- **Frontend**: Vue 3, PrimeVue 4, Tailwind CSS 4, Pinia
- **Backend**: Electron 33, better-sqlite3
- **Movil**: Capacitor 6 (Android)
- **Nube**: Supabase, TM Cloud
