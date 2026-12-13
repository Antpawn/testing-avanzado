'use strict';
/** Los 12 escenarios de usuario del estudio comparativo (fuente única de verdad para los tres enfoques). */
const c = (tipoPasajero, destino, metodoPago, canal, clase, boletos) => ({ tipoPasajero, destino, metodoPago, canal, clase, boletos });
module.exports = [
  { id: 'S01', nombre: 'Adulto, Quito, débito', compra: c('Adulto', 'Quito', 'TarjetaDebito', 'WebChrome', 'Normal', 1), total: '$5.00', habilitaCompra: true },
  { id: 'S02', nombre: 'Adulto, Loja, crédito, Ejecutivo, 3 boletos', compra: c('Adulto', 'Loja', 'TarjetaCredito', 'AppAndroid', 'Ejecutivo', 3), total: '$63.50' },
  { id: 'S03', nombre: 'Estudiante, Cuenca, transferencia', compra: c('Estudiante', 'Cuenca', 'Transferencia', 'WebFirefox', 'Normal', 1), total: '$7.20' },
  { id: 'S04', nombre: 'Tercera edad, Manta, billetera, SemiCama', compra: c('TerceraEdad', 'Manta', 'BilleteraMovil', 'AppIOS', 'SemiCama', 1), total: '$6.88' },
  { id: 'S05', nombre: 'Discapacidad, Guayaquil, Ejecutivo', compra: c('Discapacidad', 'Guayaquil', 'TarjetaDebito', 'WebChrome', 'Ejecutivo', 1), total: '$6.00' },
  { id: 'S06', nombre: 'Menor en taquilla con efectivo', compra: c('Menor', 'Quito', 'Efectivo', 'Taquilla', 'Normal', 1), total: '$2.50' },
  { id: 'S07', nombre: 'Error: efectivo fuera de taquilla', compra: c('Adulto', 'Manta', 'Efectivo', 'WebChrome', 'Normal', 1), error: 'efectivo' },
  { id: 'S08', nombre: 'Error: menor fuera de taquilla', compra: c('Menor', 'Loja', 'TarjetaDebito', 'AppIOS', 'Normal', 1), error: 'menores' },
  { id: 'S09', nombre: 'Error: descuento con varios boletos', compra: c('Estudiante', 'Quito', 'TarjetaDebito', 'WebChrome', 'Normal', 3), error: 'un boleto' },
  { id: 'S10', nombre: 'Adulto, Guayaquil, crédito, 5 boletos', compra: c('Adulto', 'Guayaquil', 'TarjetaCredito', 'WebFirefox', 'SemiCama', 5), total: '$50.50' },
  { id: 'S11', nombre: 'Recalcular al cambiar el destino', compra: c('Adulto', 'Quito', 'TarjetaDebito', 'WebChrome', 'Normal', 2), total: '$10.00', cambio: { destino: 'Loja' }, totalTrasCambio: '$28.00' },
  { id: 'S12', nombre: 'Compra completa con confirmación', compra: c('Adulto', 'Cuenca', 'TarjetaDebito', 'AppAndroid', 'Normal', 2), total: '$18.00', confirmacion: 'Compra confirmada: 2 boletos' },
];
