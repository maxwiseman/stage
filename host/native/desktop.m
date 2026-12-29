// The Mac document workflow lives here. Command-line launches retain the
// existing two-window behavior and never show a panel or alert.
#import "desktop.h"
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#import <CommonCrypto/CommonDigest.h>
#include <unistd.h>

StageDesktop *desktop;

static NSString *folder(NSSearchPathDirectory kind) {
    return [NSSearchPathForDirectoriesInDomains(kind, NSUserDomainMask, YES).firstObject
        stringByAppendingPathComponent:@"Stage"];
}

static NSString *workPath(NSURL *deck) {
    // Names alone collide (e.g. two classes with a deck called "Intro").
    // Keep the path short enough for a local agent socket.
    NSString *resolved = deck.path.stringByResolvingSymlinksInPath.precomposedStringWithCanonicalMapping;
    NSData *path = [resolved dataUsingEncoding:NSUTF8StringEncoding];
    uint8_t hash[CC_SHA256_DIGEST_LENGTH];
    CC_SHA256(path.bytes, (CC_LONG)path.length, hash);
    NSMutableString *key = [NSMutableString string];
    for (int i = 0; i < 10; i++) [key appendFormat:@"%02x", hash[i]];
    return [folder(NSCachesDirectory) stringByAppendingPathComponent:key];
}

// An agent using the existing CLI can also join a deck opened in Finder.
NSString *stage_app_socket(void) {
    NSArray<NSString *> *args = NSProcessInfo.processInfo.arguments;
    if (args.count < 3 || !([args[1] isEqual:@"agent"] || [args[1] isEqual:@"propose"])) return nil;
    return [workPath([NSURL fileURLWithPath:args[2] isDirectory:YES]) stringByAppendingPathComponent:@"agent.sock"];
}

static void configure(NSURL *deck) {
    NSBundle *app = NSBundle.mainBundle;
    setenv("STAGE_ROOT", app.resourcePath.fileSystemRepresentation, 1);
    setenv("STAGE_GPU_DIR", app.privateFrameworksPath.fileSystemRepresentation, 1);
    setenv("STAGE_DECK_GPU", [deck URLByAppendingPathComponent:@"gpu"].fileSystemRepresentation, 1);
    setenv("STAGE_APP_WORK", workPath(deck).fileSystemRepresentation, 1);
}

// The picker and the agent both start from the same editable source files.
// copyItem refuses an existing destination, including an existing empty folder.
static BOOL createDeck(NSURL *url, NSError **error) {
    NSURL *starter = [NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"Starter"];
    return [NSFileManager.defaultManager copyItemAtURL:starter toURL:url error:error];
}

static void usage(void) {
    printf("Stage for macOS\n\n"
           "  Stage new FOLDER                 Create a presentation in a new folder\n"
           "  Stage guide                      Read the authoring guide and locate the SDK\n"
           "  Stage build DECK [--out NAME.stage]  Save a compiled presentation\n"
           "  Stage check DECK                 Build with the bundled Blood compiler\n"
           "  Stage validate DECK KEY|--all    Check slides and presenter previews\n"
           "  Stage shot DECK OUT.png [ACTIONS] [--preview] [--width N]\n"
           "  Stage inspect DECK [ACTIONS] [--path FIELD] [--preview]\n"
           "  Stage run DECK ACTIONS [--record FILE]\n"
           "  Stage start DECK                 Read one rehearsal action per line\n"
           "  Stage replay DECK FILE           Verify a recording\n"
           "  Stage web DECK [--port PORT]     Preview live in a local browser\n"
           "  Stage export DECK --web [--out DIR]  Save a static website\n"
           "  Stage present DECK               Open the audience and presenter windows\n"
           "  Stage agent DECK                 Connect to an open presentation\n"
           "  Stage propose DECK ID FOLDER [TITLE] [WHY] [SLIDE] [AFTER]\n\n"
           "DECK is an editable folder or a compiled .stage presentation. Launch Stage alone for the picker.\n");
}

static NSString *workerPath(void) {
    return [NSBundle.mainBundle.bundlePath stringByAppendingPathComponent:@"Contents/Helpers/stage-build"];
}

// The default filename extension lookup only matches flat files. A saved
// talk is a package, so both document panels must request the package type.
static UTType *presentationType(void) {
    return [UTType typeWithFilenameExtension:@"stage" conformingToType:UTTypePackage];
}

static int launchWorker(NSArray<NSString *> *args, BOOL rehearsal) {
    // Keep stdin and stdout connected to the agent, including interactive sessions.
    NSString *helper = workerPath();
    char *argv[args.count + 2];
    NSUInteger next = 0;
    argv[next++] = (char *)helper.fileSystemRepresentation;
    if (rehearsal) argv[next++] = "--rehearse";
    for (NSUInteger i = 1; i < args.count; i++) argv[next++] = (char *)args[i].UTF8String;
    argv[next] = NULL;
    execv(argv[0], argv);
    perror("stage: could not start the authoring worker");
    return -2;
}

@implementation StageDesktop {
    NSURL *_next, *_current;
    NSSavePanel *_panel;
    NSPanel *_loading;
    __weak NSWindow *_audience, *_notes;
    NSRect _previous;
    BOOL _quit, _presenting, _openedNotes, _create, _exporting;
}

- (BOOL)stopping { return _quit || _next != nil; }

// Let the picker’s File menu offer the same actions as its accessory buttons.
- (BOOL)worksWhenModal { return [_panel isKindOfClass:NSOpenPanel.class] && NSApp.modalWindow == _panel; }

- (BOOL)validateMenuItem:(NSMenuItem *)item {
    if (_loading) return NO;
    if (item.action == @selector(savePresentation:)) {
        return !_panel && _audience && !_exporting &&
            [NSFileManager.defaultManager fileExistsAtPath:[_current URLByAppendingPathComponent:@"package.blood"].path];
    }
    if (item.action == @selector(exportForWeb:)) {
        item.title = _exporting ? @"Exporting for Web…" : @"Export for Web…";
        return !_panel && _audience && !_exporting;
    }
    if (!_panel) return item.action != @selector(present:) || _audience != nil;
    return self.worksWhenModal && (item.action == @selector(create:) ||
           item.action == @selector(example:) || item.action == @selector(recent:));
}

- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)app {
    _quit = YES;
    [_panel cancel:nil];
    return NSTerminateCancel;
}

- (void)select:(NSURL *)url {
    if (!url.isFileURL) return;
    if (!url.hasDirectoryPath && [@[@"package.blood", @"deck.blood", @"manifest.json"] containsObject:url.lastPathComponent])
        url = url.URLByDeletingLastPathComponent;
    if (_audience && [workPath(_current) isEqual:workPath(url)]) {
        [_panel cancel:nil];
        [_audience makeKeyAndOrderFront:nil];
        return;
    }
    _next = url;
    [_panel cancel:nil];
}

- (void)application:(NSApplication *)app openURLs:(NSArray<NSURL *> *)urls { [self select:urls.firstObject]; }

- (void)example:(id)sender {
    // Keep the signed bundle immutable even if an agent adds a slide to the example.
    NSString *base = [folder(NSApplicationSupportDirectory) stringByAppendingPathComponent:@"Examples"];
    NSString *dest = [base stringByAppendingPathComponent:@"Inertia"];
    NSFileManager *fs = NSFileManager.defaultManager;
    if (![fs fileExistsAtPath:dest]) {
        NSError *error = nil;
        NSString *source = [NSBundle.mainBundle.resourcePath stringByAppendingPathComponent:@"Inertia"];
        if (![fs createDirectoryAtPath:base withIntermediateDirectories:YES attributes:nil error:&error] ||
            ![fs copyItemAtPath:source toPath:dest error:&error]) {
            [NSApp presentError:error];
            return;
        }
    }
    [self select:[NSURL fileURLWithPath:dest isDirectory:YES]];
}

- (void)create:(id)sender {
    if (_loading) return;
    if ([_panel isKindOfClass:NSOpenPanel.class]) {
        // Leave the current modal loop before presenting the save panel.
        _create = YES;
        [_panel cancel:nil];
        return;
    }
    if (_panel) return;
    NSWindow *previous = NSApp.keyWindow;
    _panel = NSSavePanel.savePanel;
    _panel.title = @"New Presentation";
    _panel.message = @"Choose a name and location for the new deck folder.";
    _panel.nameFieldStringValue = @"Untitled";
    _panel.prompt = @"Create";
    NSModalResponse result = [_panel runModal];
    NSURL *url = _panel.URL;
    _panel = nil;
    if (result != NSModalResponseOK) {
        if (!_next && !_quit) [previous makeKeyWindow];
        return;
    }
    NSError *error = nil;
    if (createDeck(url, &error)) [self select:url];
    else [NSApp presentError:error];
}

- (void)exportForWeb:(id)sender { [self saveAsWeb:YES]; }
- (void)savePresentation:(id)sender { [self saveAsWeb:NO]; }
- (void)saveAsWeb:(BOOL)web {
    if (!_audience || _panel || _loading || _exporting) return;
    NSURL *deck = _current;
    _panel = NSSavePanel.savePanel;
    _panel.title = web ? @"Export for Web" : @"Save Presentation";
    _panel.message = web ? @"Save a website folder for this presentation. It includes presenter notes, images and models."
                         : @"Save a playable copy with notes, images and models. Keep the original deck for editing.";
    if (!web) _panel.allowedContentTypes = @[presentationType()];
    _panel.nameFieldStringValue = [deck.lastPathComponent stringByAppendingString:(web ? @" Web" : @".stage")];
    _panel.directoryURL = deck.URLByDeletingLastPathComponent;
    _panel.prompt = web ? @"Export" : @"Save";
    NSModalResponse result = [_panel runModal];
    NSURL *url = _panel.URL;
    _panel = nil;
    if (result != NSModalResponseOK || self.stopping) return;

    NSTask *task = [NSTask new];
    task.executableURL = [NSURL fileURLWithPath:workerPath()];
    task.arguments = web ? @[@"export", deck.path, @"--web", @"--out", url.path] : @[@"build", deck.path, @"--out", url.path];
    task.standardInput = NSFileHandle.fileHandleWithNullDevice;
    task.standardOutput = NSFileHandle.fileHandleWithNullDevice;
    NSPipe *errors = NSPipe.pipe;
    task.standardError = errors;
    NSError *error = nil;
    if (![task launchAndReturnError:&error]) {
        [NSApp presentError:error];
        return;
    }
    _exporting = YES;
    // Drain the pipe while the compiler runs, off the animation thread. A
    // long diagnostic must never stall compilation or the open presentation.
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        NSData *log = [errors.fileHandleForReading readDataToEndOfFile];
        [task waitUntilExit];
        dispatch_async(dispatch_get_main_queue(), ^{
            self->_exporting = NO;
            if (self->_quit) return;
            if (task.terminationStatus == 0) {
                [NSWorkspace.sharedWorkspace activateFileViewerSelectingURLs:@[url]];
                return;
            }
            NSString *details = [[NSString alloc] initWithData:log encoding:NSUTF8StringEncoding];
            NSAlert *alert = [NSAlert new];
            alert.messageText = [NSString stringWithFormat:@"Stage couldn’t export “%@”.", deck.lastPathComponent];
            NSString *trimmed = [details stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
            NSString *reason = [trimmed componentsSeparatedByString:@"\n"].lastObject;
            if ([reason hasPrefix:@"stage: "]) reason = [reason substringFromIndex:7];
            alert.informativeText = reason.length ? reason : @"Check the deck and choose a writable folder outside it.";
            [alert addButtonWithTitle:@"OK"];
            if (details.length) [alert addButtonWithTitle:@"Copy Details"];
            if ([alert runModal] == NSAlertSecondButtonReturn) {
                [NSPasteboard.generalPasteboard clearContents];
                [NSPasteboard.generalPasteboard setString:details forType:NSPasteboardTypeString];
            }
        });
    });
}

- (void)open:(id)sender {
    if (_panel || _loading) return;
    do {
        _create = NO;
        [self chooseFolder];
        if (!_create || _next || _quit) break;
        [self create:nil];
    } while (!_quit && !_next && !_audience);
}

- (void)chooseFolder {
    NSOpenPanel *panel = NSOpenPanel.openPanel;
    _panel = panel;
    _panel.title = @"Open Presentation";
    _panel.message = @"Choose a deck folder or .stage presentation from a trusted source.";
    panel.canChooseFiles = YES;
    panel.allowedContentTypes = @[UTTypeFolder, presentationType()];
    panel.canChooseDirectories = YES;
    _panel.canCreateDirectories = NO;
    _panel.prompt = @"Open";
    NSButton *create = [NSButton buttonWithTitle:@"New Presentation…"
        image:[NSImage imageWithSystemSymbolName:@"plus" accessibilityDescription:nil]
        target:self action:@selector(create:)];
    [create sizeToFit];
    NSStackView *actions = [NSStackView stackViewWithViews:@[create]];
    actions.orientation = NSUserInterfaceLayoutOrientationHorizontal;
    actions.alignment = NSLayoutAttributeCenterY;
    actions.spacing = 10;
    actions.edgeInsets = NSEdgeInsetsMake(14, 20, 14, 20);
    if (NSDocumentController.sharedDocumentController.recentDocumentURLs.count) {
        NSPopUpButton *recent = [[NSPopUpButton alloc] initWithFrame:NSZeroRect pullsDown:YES];
        [recent addItemWithTitle:@"Open Recent"];
        recent.lastItem.image = [NSImage imageWithSystemSymbolName:@"clock.arrow.circlepath" accessibilityDescription:nil];
        [self addRecentItems:recent.menu];
        [recent sizeToFit];
        [actions addArrangedSubview:recent];
    }
    NSButton *sample = [NSButton buttonWithTitle:@"Inertia Example"
        image:[NSImage imageWithSystemSymbolName:@"play.rectangle" accessibilityDescription:nil]
        target:self action:@selector(example:)];
    sample.toolTip = @"Open the editable Inertia example";
    [sample sizeToFit];
    [actions addArrangedSubview:sample];
    [actions setFrameSize:actions.fittingSize];
    _panel.accessoryView = actions;
    panel.accessoryViewDisclosed = YES;
    NSModalResponse result = [panel runModal];
    NSURL *url = _panel.URL;
    _panel = nil;
    if (result == NSModalResponseOK) [self select:url];
}

- (void)recent:(NSMenuItem *)item { [self select:item.representedObject]; }

- (void)addRecentItems:(NSMenu *)menu {
    NSArray<NSURL *> *urls = NSDocumentController.sharedDocumentController.recentDocumentURLs;
    NSCountedSet *names = [[NSCountedSet alloc] initWithArray:[urls valueForKey:@"lastPathComponent"]];
    for (NSURL *url in urls) {
        NSString *title = url.lastPathComponent;
        if ([names countForObject:title] > 1)
            title = [title stringByAppendingFormat:@" — %@", url.URLByDeletingLastPathComponent.path.stringByAbbreviatingWithTildeInPath];
        NSMenuItem *item = [menu addItemWithTitle:title action:@selector(recent:) keyEquivalent:@""];
        item.representedObject = url;
        item.toolTip = url.path;
        item.target = self;
    }
}

- (void)menuNeedsUpdate:(NSMenu *)menu {
    [menu removeAllItems];
    [self addRecentItems:menu];
    if (menu.numberOfItems) [menu addItem:NSMenuItem.separatorItem];
    [menu addItemWithTitle:@"Clear Menu" action:@selector(clearRecentDocuments:) keyEquivalent:@""].target = NSDocumentController.sharedDocumentController;
}

- (void)addFileMenu:(NSMenu *)bar {
    NSMenu *file = [[NSMenu alloc] initWithTitle:@"File"];
    [bar addItemWithTitle:@"" action:nil keyEquivalent:@""].submenu = file;
    [file addItemWithTitle:@"New Presentation…" action:@selector(create:) keyEquivalent:@"n"].target = self;
    [file addItemWithTitle:@"Open…" action:@selector(open:) keyEquivalent:@"o"].target = self;
    NSMenu *recent = [[NSMenu alloc] initWithTitle:@"Open Recent"];
    [file addItemWithTitle:recent.title action:nil keyEquivalent:@""].submenu = recent;
    recent.delegate = self;
    [file addItemWithTitle:@"Open Inertia Example" action:@selector(example:) keyEquivalent:@""].target = self;
    [file addItem:NSMenuItem.separatorItem];
    [file addItemWithTitle:@"Close" action:@selector(performClose:) keyEquivalent:@"w"];
    [file addItem:NSMenuItem.separatorItem];
    [file addItemWithTitle:@"Save Presentation…" action:@selector(savePresentation:) keyEquivalent:@"s"].target = self;
    [file addItemWithTitle:@"Export for Web…" action:@selector(exportForWeb:) keyEquivalent:@"e"].target = self;
    [file addItemWithTitle:@"Present" action:@selector(present:) keyEquivalent:@"\r"].target = self;
}

- (NSURL *)nextDeck {
    _audience = _notes = nil;
    _presenting = NO;
    [_loading close];
    _loading = nil;
    if (!_next && !_quit) [self open:nil];
    if (!_next || _quit) return nil;
    _current = _next;
    _next = nil;
    return _current;
}

- (void)waitForBuild:(NSTask *)task {
    // Don't leave the Dock icon bouncing while the compiler prepares its first deck.
    _loading = [[NSPanel alloc] initWithContentRect:NSMakeRect(0, 0, 360, 88)
        styleMask:NSWindowStyleMaskTitled backing:NSBackingStoreBuffered defer:NO];
    _loading.releasedWhenClosed = NO;
    _loading.title = @"Stage";
    NSProgressIndicator *spinner = [[NSProgressIndicator alloc] initWithFrame:NSMakeRect(24, 28, 32, 32)];
    spinner.style = NSProgressIndicatorStyleSpinning;
    [spinner startAnimation:nil];
    [_loading.contentView addSubview:spinner];
    NSTextField *label = [NSTextField labelWithString:[NSString stringWithFormat:@"Opening %@…", _current.lastPathComponent]];
    label.lineBreakMode = NSLineBreakByTruncatingMiddle;
    label.frame = NSMakeRect(72, 33, 266, 21);
    [_loading.contentView addSubview:label];
    [_loading center];
    // A warm open can finish before the panel would be useful.
    NSDate *show = [NSDate dateWithTimeIntervalSinceNow:.22];
    while (task.running) {
        @autoreleasepool {
            if (!_loading.visible && show.timeIntervalSinceNow <= 0) [_loading makeKeyAndOrderFront:nil];
            NSEvent *event = [NSApp nextEventMatchingMask:NSEventMaskAny untilDate:[NSDate dateWithTimeIntervalSinceNow:.04]
                                                   inMode:NSDefaultRunLoopMode dequeue:YES];
            if (event) [NSApp sendEvent:event];
            if (_quit && task.running) { [task terminate]; break; }
        }
    }
    [_loading close];
    _loading = nil;
}

- (void)showDeck:(NSWindow *)window presenter:(NSWindow *)notes {
    _audience = window;
    _notes = notes;
    [NSDocumentController.sharedDocumentController noteNewRecentDocumentURL:_current];
    window.representedURL = _current;
    NSTitlebarAccessoryViewController *accessory = [NSTitlebarAccessoryViewController new];
    NSButton *play = [NSButton buttonWithTitle:@"Present" image:[NSImage imageWithSystemSymbolName:@"play.fill"
        accessibilityDescription:nil] target:self action:@selector(present:)];
    play.toolTip = @"Present (⌘Return)";
    [play sizeToFit];
    NSView *slot = [[NSView alloc] initWithFrame:NSMakeRect(0, 0, play.frame.size.width + 10, play.frame.size.height)];
    play.autoresizingMask = NSViewMinYMargin | NSViewMaxYMargin;
    [slot addSubview:play];
    accessory.view = slot;
    accessory.layoutAttribute = NSLayoutAttributeRight;
    [window addTitlebarAccessoryViewController:accessory];
    [window makeKeyAndOrderFront:nil];
    [NSApp activate];
}

- (void)present:(id)sender {
    if (!_audience || _presenting || (_audience.styleMask & NSWindowStyleMaskFullScreen)) return;
    _previous = _audience.frame;
    _presenting = YES;
    _openedNotes = NO;
    for (NSScreen *screen in NSScreen.screens) {
        if (screen == _audience.screen) continue;
        _openedNotes = !_notes.visible;
        [_notes makeKeyAndOrderFront:nil];
        [_audience setFrame:NSInsetRect(screen.visibleFrame, 80, 80) display:YES];
        break;
    }
    [_audience makeKeyAndOrderFront:nil];
    [_audience toggleFullScreen:nil];
}

- (void)leftFullScreen {
    if (!_presenting) return;
    _presenting = NO;
    if (_openedNotes) [_notes orderOut:nil];
    [_audience setFrame:_previous display:YES];
}

@end

void sg_open_error(const uint8_t *message, size_t n, const uint8_t *log, size_t length) {
    @autoreleasepool {
        if (!desktop || desktop.stopping) return;
        NSString *summary = [[NSString alloc] initWithBytes:message length:n encoding:NSUTF8StringEncoding];
        NSString *details = length ? [[NSString alloc] initWithBytes:log length:length encoding:NSUTF8StringEncoding] : nil;
        NSAlert *alert = [NSAlert new];
        alert.messageText = details.length ? summary : @"Stage couldn’t open this deck.";
        alert.informativeText = details.length
            ? @"Copy the error details to share with the deck’s author, or choose another presentation." : summary;
        [alert addButtonWithTitle:@"Choose Another…"];
        if (details.length) [alert addButtonWithTitle:@"Copy Details"];
        if ([alert runModal] == NSAlertSecondButtonReturn) {
            [NSPasteboard.generalPasteboard clearContents];
            [NSPasteboard.generalPasteboard setString:details forType:NSPasteboardTypeString];
        }
    }
}

// 0 means a CLI invocation. A positive count is the UTF-8 deck path to open.
// -1 exits cleanly, including on a cancelled picker. -2 reports a CLI error.
int64_t sg_application(uint8_t *path, size_t capacity) {
    @autoreleasepool {
        if (![NSBundle.mainBundle.bundleIdentifier isEqual:@"com.maxwiseman.Stage"]) return 0;
        NSArray<NSString *> *args = NSProcessInfo.processInfo.arguments;
        NSString *command = args.count > 1 ? args[1] : @"";
        if ([@[@"help", @"--help", @"-h"] containsObject:command]) {
            usage();
            return -1;
        }
        if ([command isEqual:@"guide"]) {
            NSString *root = NSBundle.mainBundle.resourcePath;
            NSString *guide = [NSString stringWithContentsOfFile:[root stringByAppendingPathComponent:@"Starter/AGENTS.md"]
                encoding:NSUTF8StringEncoding error:nil];
            if (!guide) return -2;
            printf("%s\nStage executable: %s\nStage resources: %s\n", guide.UTF8String,
                   NSBundle.mainBundle.executablePath.UTF8String, root.UTF8String);
            return -1;
        }
        if ([command isEqual:@"new"]) {
            if (args.count != 3 || !args[2].length || [args[2] containsString:@"\n"]) {
                fprintf(stderr, "Usage: Stage new FOLDER\n");
                return -2;
            }
            NSURL *deck = [NSURL fileURLWithPath:args[2] isDirectory:YES];
            NSError *error = nil;
            if (!createDeck(deck, &error)) {
                fprintf(stderr, "stage: %s\n", error.localizedDescription.UTF8String);
                return -2;
            }
            printf("Created %s\nRead AGENTS.md in that folder to start editing.\n", deck.path.UTF8String);
            return -1;
        }
        BOOL rehearsal = [@[@"validate", @"inspect", @"run", @"start", @"replay"] containsObject:command];
        BOOL native = [@[@"check", @"shot", @"present", @"agent", @"propose"] containsObject:command];
        BOOL worker = [@[@"build", @"web", @"export"] containsObject:command];
        if (native || rehearsal || worker) {
            if (args.count < 3 || !args[2].length || [args[2] containsString:@"\n"]) {
                usage();
                return -2;
            }
            configure([NSURL fileURLWithPath:args[2] isDirectory:YES]);
            if (rehearsal || worker) return launchWorker(args, rehearsal);
            return 0;
        }
        if (args.count >= 3 && ![command hasPrefix:@"-"]) {
            fprintf(stderr, "stage: unknown command '%s'. Run Stage --help.\n", command.UTF8String);
            return -2;
        }
        if (!desktop) {
            [NSApplication sharedApplication];
            [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
            desktop = [StageDesktop new];
            NSApp.delegate = desktop;
            NSMenu *bar = [NSMenu new];
            NSMenu *app = [[NSMenu alloc] initWithTitle:@"Stage"];
            [bar addItemWithTitle:@"" action:nil keyEquivalent:@""].submenu = app;
            [app addItemWithTitle:@"Quit Stage" action:@selector(terminate:) keyEquivalent:@"q"];
            [desktop addFileMenu:bar];
            NSApp.mainMenu = bar;
            if (args.count == 2 && ![args[1] hasPrefix:@"-"])
                [desktop select:[NSURL fileURLWithPath:args[1]]];
            [NSApp finishLaunching];
            [NSApp activate];
        } else {
            stage_end_session();
        }
        for (;;) {
            NSURL *url = [desktop nextDeck];
            if (!url) return -1;
            NSData *name = [url.path dataUsingEncoding:NSUTF8StringEncoding];
            if (name.length > capacity || [url.path containsString:@"\n"] ||
                (![NSFileManager.defaultManager fileExistsAtPath:[url URLByAppendingPathComponent:@"package.blood"].path] &&
                 ![NSFileManager.defaultManager fileExistsAtPath:[url URLByAppendingPathComponent:@"manifest.json"].path])) {
                const char *msg = "Choose an editable Stage deck or a .stage presentation.";
                sg_open_error((const uint8_t *)msg, strlen(msg), NULL, 0);
                continue;
            }
            configure(url);
            memcpy(path, name.bytes, name.length);
            return (int64_t)name.length;
        }
    }
}
