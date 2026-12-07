
const API_URL = "https://saavn.sumit.co/api";

// Reusable API handler
const apiRequest = async (endpoint, params = {}) => {
    try {
        const url = new URL(`${API_URL}${endpoint}`);

        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
                url.searchParams.append(key, value);
            }
        });

        const response = await fetch(url.toString());

        if (!response.ok) {
            throw new Error(
                `API Error: ${response.status} ${response.statusText}`
            );
        }

        return await response.json();

    } catch (error) {
        console.error("JioSaavn API Error:", error);
        throw error;
    }
};


// 1. Search songs
export const getSongsByQuery = async (
    query,
    page = 0,
    limit = 20
) => {
    return apiRequest("/search/songs", {
        query,
        page,
        limit
    });
};


// 2. Get song details by ID
export const getSongsById = async (id) => {
    return apiRequest(`/songs/${encodeURIComponent(id)}`);
};


// 3. Get song suggestions
export const getSongsSuggestions = async (
    id,
    limit = 10
) => {
    return apiRequest(
        `/songs/${encodeURIComponent(id)}/suggestions`,
        { limit }
    );
};


// 4. Search albums
export const searchAlbumByQuery = async (
    query,
    page = 0,
    limit = 20
) => {
    return apiRequest("/search/albums", {
        query,
        page,
        limit
    });
};


// 5. Get album details by ID
export const getAlbumById = async (id) => {
    return apiRequest("/albums", { id });
};


// 6. Search artists
export const searchArtistsByQuery = async (
    query,
    page = 0,
    limit = 20
) => {
    return apiRequest("/search/artists", {
        query,
        page,
        limit
    });
};


// 7. Search playlists
export const searchPlaylistsByQuery = async (
    query,
    page = 0,
    limit = 20
) => {
    return apiRequest("/search/playlists", {
        query,
        page,
        limit
    });
};


// 8. Global search
export const searchAll = async (query) => {
    return apiRequest("/search", { query });
};


// 9. Get multiple songs by IDs
export const getSongsByIds = async (ids) => {
    return apiRequest("/songs", {
        ids: Array.isArray(ids) ? ids.join(",") : ids
    });
};


// 10. Get playlist details
export const getPlaylistById = async (id) => {
    return apiRequest("/playlists", { id });
};
