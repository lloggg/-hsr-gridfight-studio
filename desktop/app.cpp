#define UNICODE
#define _UNICODE
#include <windows.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <shellapi.h>
#include <wrl.h>
#include <string>
#include "WebView2.h"
using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;

namespace {
constexpr wchar_t title[] = L"入画奇航 · 配队计算器 v0.2.0";
constexpr wchar_t home[] = L"https://app.gridfight.example/index.html";
HWND window;
ComPtr<ICoreWebView2Controller> controller;
ComPtr<ICoreWebView2> view;
ComPtr<ICoreWebView2Environment> environment;

void resize() {
    RECT area{};
    GetClientRect(window, &area);
    if (controller) controller->put_Bounds(area);
}
HRESULT failure(HRESULT hr) {
    wchar_t message[256];
    swprintf_s(message, L"无法启动计算器（0x%08X）。请检查 Microsoft Edge WebView2 Runtime 是否已安装，以及本地用户目录是否可写。", static_cast<unsigned>(hr));
    MessageBoxW(window, message, title, MB_ICONERROR);
    PostMessageW(window, WM_CLOSE, 0, 0);
    return hr;
}
HRESULT openView(HRESULT hr, ICoreWebView2Controller* value) {
    if (FAILED(hr) || !value) return failure(FAILED(hr) ? hr : E_FAIL);
    controller = value;
    if (FAILED(hr = controller->get_CoreWebView2(&view))) return failure(hr);
    EventRegistrationToken token{};
    hr = view->AddWebResourceRequestedFilter(L"https://app.gridfight.example/*", COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
    if (FAILED(hr)) return failure(hr);
    hr = view->add_WebResourceRequested(Callback<ICoreWebView2WebResourceRequestedEventHandler>(
        [](ICoreWebView2*, ICoreWebView2WebResourceRequestedEventArgs* args) -> HRESULT {
            ComPtr<ICoreWebView2WebResourceRequest> request;
            LPWSTR uri = nullptr;
            if (FAILED(args->get_Request(&request)) || FAILED(request->get_Uri(&uri))) return E_FAIL;
            int resource = wcscmp(uri, home) == 0 ? 101 : wcscmp(uri, L"https://app.gridfight.example/handbook.html") == 0 ? 103 : 0;
            bool page = resource != 0;
            CoTaskMemFree(uri);
            ComPtr<IStream> stream;
            if (page) {
                auto module = GetModuleHandleW(nullptr);
                auto info = FindResourceW(module, MAKEINTRESOURCEW(resource), RT_RCDATA);
                if (!info) return failure(HRESULT_FROM_WIN32(GetLastError()));
                auto data = static_cast<const BYTE*>(LockResource(LoadResource(module, info)));
                if (!data) return failure(E_FAIL);
                stream.Attach(SHCreateMemStream(data, SizeofResource(module, info)));
                if (!stream) return failure(E_OUTOFMEMORY);
            }
            ComPtr<ICoreWebView2WebResourceResponse> response;
            auto status = environment->CreateWebResourceResponse(stream.Get(), page ? 200 : 404, page ? L"OK" : L"Not Found",
                L"Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store", &response);
            return FAILED(status) ? status : args->put_Response(response.Get());
        }).Get(), &token);
    if (FAILED(hr)) return failure(hr);
    hr = view->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
        [](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* args) -> HRESULT {
            LPWSTR uri = nullptr;
            BOOL user = FALSE;
            args->get_IsUserInitiated(&user);
            if (SUCCEEDED(args->get_Uri(&uri))) {
                if (user && wcsncmp(uri, L"https://", 8) == 0) ShellExecuteW(window, L"open", uri, nullptr, nullptr, SW_SHOWNORMAL);
                CoTaskMemFree(uri);
            }
            return args->put_Handled(TRUE);
        }).Get(), &token);
    if (FAILED(hr)) return failure(hr);
    resize();
    controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
    hr = view->Navigate(home);
    return FAILED(hr) ? failure(hr) : S_OK;
}
LRESULT CALLBACK handle(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    switch (msg) {
        case WM_SIZE: resize(); return 0;
        case WM_MOVE: if (controller) controller->NotifyParentWindowPositionChanged(); break;
        case WM_SETFOCUS: if (controller) controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC); return 0;
        case WM_DESTROY:
            if (controller) controller->Close();
            view.Reset(); controller.Reset(); environment.Reset(); PostQuitMessage(0); return 0;
    }
    return DefWindowProcW(hwnd, msg, wp, lp);
}
}
int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR, int show) {
    if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 1;
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    WNDCLASSW wc{};
    wc.lpfnWndProc = handle; wc.hInstance = instance; wc.lpszClassName = L"GridFightStudioWindow";
    wc.hCursor = LoadCursor(nullptr, IDC_ARROW); wc.hIcon = LoadIcon(instance, MAKEINTRESOURCEW(102));
    RegisterClassW(&wc);
    window = CreateWindowW(wc.lpszClassName, title, WS_OVERLAPPEDWINDOW, CW_USEDEFAULT, CW_USEDEFAULT,
        1280, 860, nullptr, nullptr, instance, nullptr);
    if (!window) { CoUninitialize(); return 1; }
    ShowWindow(window, show);
    PWSTR local = nullptr;
    HRESULT hr = SHGetKnownFolderPath(FOLDERID_LocalAppData, KF_FLAG_CREATE, nullptr, &local);
    if (SUCCEEDED(hr)) {
        std::wstring profile = std::wstring(local) + L"\\GridFightStudioPublic";
        CoTaskMemFree(local);
        CreateDirectoryW(profile.c_str(), nullptr);
        profile += L"\\WebView2";
        hr = CreateCoreWebView2EnvironmentWithOptions(nullptr, profile.c_str(), nullptr,
            Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
            [](HRESULT result, ICoreWebView2Environment* env) -> HRESULT {
                if (FAILED(result) || !env) return failure(FAILED(result) ? result : E_FAIL);
                environment = env;
                auto status = env->CreateCoreWebView2Controller(window,
                    Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(openView).Get());
                return FAILED(status) ? failure(status) : S_OK;
            }).Get());
    }
    if (FAILED(hr)) failure(hr);
    MSG event{};
    while (GetMessageW(&event, nullptr, 0, 0) > 0) { TranslateMessage(&event); DispatchMessageW(&event); }
    CoUninitialize();
    return 0;
}
