/* Direct URL songpack import for FNF Web Engine */
(() => {
    const controls = [
        {
            input: document.getElementById("songpack-url"),
            button: document.getElementById("songpack-url-load"),
            status: document.getElementById("songpack-url-status")
        },
        {
            input: document.getElementById("mobile-songpack-url"),
            button: document.getElementById("mobile-songpack-url-load"),
            status: document.getElementById("mobile-songpack-url-status")
        }
    ].filter(item => item.input && item.button && item.status);

    async function importFromUrl(url, status, button) {
        if (!url) {
            status.textContent = "Paste a direct link to a .zip or .wem songpack file.";
            return;
        }

        let parsedUrl;
        try {
            parsedUrl = new URL(url);
            if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
                throw new Error("Only HTTP and HTTPS links are supported.");
            }
        } catch (error) {
            status.textContent = error.message || "Please enter a valid URL.";
            return;
        }

        button.disabled = true;
        status.textContent = "Downloading songpack…";

        try {
            const response = await fetch(parsedUrl.href);
            if (!response.ok) {
                throw new Error(`Download failed (HTTP ${response.status}).`);
            }

            const buffer = await response.arrayBuffer();
            if (!buffer.byteLength) throw new Error("The URL returned an empty file.");

            const nameFromUrl = decodeURIComponent(parsedUrl.pathname.split("/").pop() || "songpack.zip");
            const fileName = /\.(wem|zip)$/i.test(nameFromUrl) ? nameFromUrl : "songpack.zip";
            const packId = "url_pack_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);

            status.textContent = "Importing songpack…";
            await saveWemToDB(packId, fileName, buffer);
            const count = await loadSongpackArchive(buffer, fileName, packId);

            if (count > 0) {
                status.textContent = `Imported ${count} song(s) from URL.`;
                controls.forEach(item => {
                    if (item.input !== document.activeElement) item.input.value = "";
                });
            } else {
                status.textContent = "No playable songs found. Check the ZIP structure and make sure it contains audio and chart files.";
            }
        } catch (error) {
            console.error("Direct songpack URL import failed:", error);
            status.textContent = error.message || "Could not download or import this songpack.";
        } finally {
            button.disabled = false;
        }
    }

    controls.forEach(({ input, button, status }) => {
        button.addEventListener("click", () => importFromUrl(input.value.trim(), status, button));
        input.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                event.preventDefault();
                importFromUrl(input.value.trim(), status, button);
            }
        });
    });
})();
