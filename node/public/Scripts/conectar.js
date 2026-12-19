// Envía el formulario por fetch: así la contraseña va en el cuerpo (nunca en la URL),
// se puede mostrar el error sin recargar y se borra el campo apenas se envía.
const form = document.getElementById('form-ssh');
const errorBox = document.getElementById('ssh-error');
const btn = document.getElementById('btn-ssh');

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.style.display = 'none';
    btn.disabled = true;
    btn.textContent = 'Conectando e instalando la clave...';

    const body = new URLSearchParams(new FormData(form));
    form.password.value = '';   // ya no hace falta en pantalla

    try {
        const resp = await fetch('/sshConect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body
        });
        const data = await resp.json();

        if (resp.ok && data.success) {
            window.location.href = data.redirect || '/conectar';
            return;
        }
        errorBox.textContent = data.message || 'No se pudo conectar';   // textContent: nada de HTML inyectado
        errorBox.style.display = 'block';
    } catch {
        errorBox.textContent = 'No se pudo comunicar con el servidor de la página';
        errorBox.style.display = 'block';
    }
    btn.disabled = false;
    btn.textContent = 'Conectar';
});
