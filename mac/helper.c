// Embedded, isolated CPython. Only the packaged entry module can run.
#include <Python.h>
#include <mach-o/dyld.h>
#include <limits.h>
#include <string.h>
#include <stdio.h>

static void check(PyStatus status) {
    if (PyStatus_Exception(status)) Py_ExitStatusException(status);
}
int main(int argc, char **argv) {
    if (argc != 2 || (strcmp(argv[1], "check") && strcmp(argv[1], "install"))) {
        fputs("ACTION\n", stdout);
        return 2;
    }
    char buf[PATH_MAX], path[PATH_MAX];
    uint32_t size = sizeof(buf);
    if (_NSGetExecutablePath(buf, &size) || !realpath(buf, path)) return 2;
    for (int i = 0; i < 2; i++) {
        char *p = strrchr(path, '/');
        if (!p) return 2;
        *p = 0;
    }
    PyConfig config;
    PyConfig_InitIsolatedConfig(&config);
    config.site_import = 0;
    config.write_bytecode = 0;
    config.parse_argv = 0;
    config.module_search_paths_set = 1;
    const char *dirs[] = {"Resources/python.zip", "Frameworks", "Resources/tools"};
    for (int i=0; i<3; i++) {
        if (snprintf(buf, sizeof(buf), "%s/%s", path, dirs[i]) >= (int)sizeof(buf)) return 2;
        wchar_t *item = Py_DecodeLocale(buf, NULL);
        if (!item) return 2;
        check(PyWideStringList_Append(&config.module_search_paths, item));
        PyMem_RawFree(item);
    }
    check(PyConfig_SetBytesString(&config, &config.home, path));
    check(PyConfig_SetBytesArgv(&config, argc, argv));
    check(PyConfig_SetString(&config, &config.run_module, L"manual"));
    check(Py_InitializeFromConfig(&config));
    PyConfig_Clear(&config);
    return Py_RunMain();
}
